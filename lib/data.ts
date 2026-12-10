import crypto from "node:crypto";
import { del as blobDel } from "@vercel/blob";
import * as kv from "./store";
import type { Gallery, Photo, Pick, PickState, PublicGallery } from "./types";

const ALPHA = "abcdefghijkmnpqrstuvwxyz23456789";
export function rid(n = 10): string {
  return Array.from(crypto.randomBytes(n), (b) => ALPHA[b % 32]).join("");
}

// Claves en Redis. Lo que escribe el cliente (elecciones, envío, actividad) va en claves
// propias para que nunca sobrescriba lo que edita el fotógrafo (datos y notas de la galería).
const K = {
  all: "galleries",
  gallery: (id: string) => `gallery:${id}`,
  token: (t: string) => `token:${t}`,
  photos: (id: string) => `photos:${id}`,
  picks: (id: string) => `picks:${id}`,
  sent: (id: string) => `sent:${id}`,
  activity: (id: string) => `activity:${id}`,
  seen: (id: string) => `seen:${id}`,
};

type Stored = Omit<Gallery, "activityAt" | "seenAt">;

async function hydrate(g: Stored | null): Promise<Gallery | null> {
  if (!g) return null;
  const [sent, activityAt, seenAt] = await Promise.all([
    kv.get<Gallery["sent"]>(K.sent(g.id)),
    kv.get<number>(K.activity(g.id)),
    kv.get<number>(K.seen(g.id)),
  ]);
  return {
    ...g,
    notes: g.notes || "",
    message: g.message || "",
    sent: sent ?? g.sent ?? null,
    activityAt: Number(activityAt) || 0,
    seenAt: Number(seenAt) || 0,
  };
}

function toStored(g: Gallery): Stored {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { activityAt, seenAt, ...rest } = g;
  return rest;
}

/** Última actividad del cliente (incluye elecciones hechas antes de que existiera el registro de actividad). */
export function lastActivity(g: Gallery, picks: Record<string, Pick>): number {
  let t = Math.max(g.activityAt, g.sent?.at || 0);
  for (const p of Object.values(picks)) if (p.at > t && (p.s || p.note)) t = p.at;
  return t;
}

export function publicGallery(g: Gallery): PublicGallery {
  return { id: g.id, title: g.title, client: g.client, date: g.date, limit: g.limit, message: g.message, sent: g.sent };
}

export async function listGalleries(): Promise<Gallery[]> {
  const ids = await kv.smembers(K.all);
  const gs = await Promise.all(ids.map(async (id) => hydrate(await kv.get<Stored>(K.gallery(id)))));
  return gs.filter((g): g is Gallery => !!g).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getGallery(id: string): Promise<Gallery | null> {
  return hydrate(await kv.get<Stored>(K.gallery(id)));
}

export async function galleryByToken(token: string): Promise<Gallery | null> {
  if (!/^[a-z0-9]{8,64}$/.test(token)) return null;
  const id = await kv.get<string>(K.token(token));
  return id ? getGallery(id) : null;
}

export async function createGallery(input: Partial<Gallery>): Promise<Gallery> {
  const g: Stored = {
    id: rid(10),
    token: rid(24),
    title: line(input.title, 120) || "Sin título",
    client: line(input.client, 120),
    date: validDate(input.date),
    limit: count(input.limit),
    createdAt: Date.now(),
    sent: null,
    notes: text(input.notes, 5000),
    message: text(input.message, 1500),
  };
  await kv.set(K.gallery(g.id), g);
  await kv.set(K.token(g.token), g.id);
  await kv.sadd(K.all, g.id);
  await kv.set(K.seen(g.id), Date.now());
  return (await hydrate(g))!;
}

export async function updateGallery(id: string, patch: Partial<Gallery>): Promise<Gallery | null> {
  const g = await getGallery(id);
  if (!g) return null;
  if (patch.title !== undefined) g.title = line(patch.title, 120) || g.title;
  if (patch.client !== undefined) g.client = line(patch.client, 120);
  if (patch.date !== undefined) g.date = validDate(patch.date);
  if (patch.limit !== undefined) g.limit = count(patch.limit);
  if (patch.notes !== undefined) g.notes = text(patch.notes, 5000);
  if (patch.message !== undefined) g.message = text(patch.message, 1500);
  await kv.set(K.gallery(id), toStored(g));
  return g;
}

export async function markSeen(id: string): Promise<number> {
  const t = Date.now();
  await kv.set(K.seen(id), t);
  return t;
}

const touch = (id: string) => kv.set(K.activity(id), Date.now());

export async function setSent(id: string, sent: NonNullable<Gallery["sent"]>): Promise<void> {
  await kv.set(K.sent(id), sent);
  await touch(id);
}

export async function deleteGallery(id: string): Promise<void> {
  const g = await getGallery(id);
  if (!g) return;
  const ps = await listPhotos(id);
  await removeBlobs(ps.flatMap((p) => [p.full, p.th]));
  await kv.del(K.gallery(id), K.token(g.token), K.photos(id), K.picks(id), K.sent(id), K.activity(id), K.seen(id));
  await kv.srem(K.all, id);
}

export async function listPhotos(gid: string): Promise<Photo[]> {
  const h = await kv.hgetall<Photo>(K.photos(gid));
  return Object.values(h).sort((a, b) => a.n - b.n || a.at - b.at);
}

export async function addPhoto(gid: string, input: Partial<Photo>): Promise<Photo> {
  const existing = await listPhotos(gid);
  const p: Photo = {
    id: rid(10),
    name: line(input.name, 160) || "foto",
    full: String(input.full || ""),
    th: String(input.th || ""),
    w: Number(input.w) || 0,
    h: Number(input.h) || 0,
    n: existing.reduce((m, x) => Math.max(m, x.n), 0) + 1,
    at: Date.now(),
  };
  await kv.hset(K.photos(gid), p.id, p);
  return p;
}

export async function deletePhoto(gid: string, pid: string): Promise<void> {
  await deletePhotos(gid, [pid]);
}

/** Borra varias fotos de una galería (datos, elecciones y archivos). Devuelve cuántas borró. */
export async function deletePhotos(gid: string, ids: string[]): Promise<number> {
  const h = await kv.hgetall<Photo>(K.photos(gid));
  const found = [...new Set(ids)].filter((id) => h[id]);
  if (!found.length) return 0;
  await kv.hdel(K.photos(gid), ...found);
  await kv.hdel(K.picks(gid), ...found);
  await removeBlobs(found.flatMap((id) => [h[id].full, h[id].th]));
  return found.length;
}

export const listPicks = (gid: string) => kv.hgetall<Pick>(K.picks(gid));

export async function setPick(gid: string, pid: string, s: PickState, note: string): Promise<Pick | null> {
  const photos = await kv.hgetall<Photo>(K.photos(gid));
  if (!photos[pid]) return null;
  const pick: Pick = { s, note: text(note, 1000), at: Date.now() };
  await kv.hset(K.picks(gid), pid, pick);
  await touch(gid);
  return pick;
}

async function removeBlobs(urls: string[]) {
  const remote = urls.filter((u) => u.startsWith("https://"));
  const local = urls.filter((u) => u.startsWith("/api/dev-blob/"));
  local.forEach((u) => kv.devBlobs.delete(u.split("/").pop() || ""));
  if (remote.length && kv.blobEnabled) {
    for (let i = 0; i < remote.length; i += 200) {
      try {
        await blobDel(remote.slice(i, i + 200));
      } catch (e) {
        console.error("No se pudieron borrar archivos de Blob", e);
      }
    }
  }
}

/** Una línea: sin saltos ni caracteres de control. */
function line(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
/** Texto libre: conserva saltos de línea. */
function text(v: unknown, max: number): string {
  return String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function validDate(v: unknown): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "";
}
function count(v: unknown): number {
  return Math.max(0, Math.min(9999, Math.floor(Number(v) || 0)));
}
