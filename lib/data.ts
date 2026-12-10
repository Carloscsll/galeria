import crypto from "node:crypto";
import { del as blobDel } from "@vercel/blob";
import * as kv from "./store";
import type { Gallery, Photo, Pick, PickState } from "./types";

const ALPHA = "abcdefghijkmnpqrstuvwxyz23456789";
export function rid(n = 10): string {
  return Array.from(crypto.randomBytes(n), (b) => ALPHA[b % 32]).join("");
}

const K = {
  all: "galleries",
  gallery: (id: string) => `gallery:${id}`,
  token: (t: string) => `token:${t}`,
  photos: (id: string) => `photos:${id}`,
  picks: (id: string) => `picks:${id}`,
};

export async function listGalleries(): Promise<Gallery[]> {
  const ids = await kv.smembers(K.all);
  const gs = await Promise.all(ids.map((id) => kv.get<Gallery>(K.gallery(id))));
  return gs.filter((g): g is Gallery => !!g).sort((a, b) => b.createdAt - a.createdAt);
}

export const getGallery = (id: string) => kv.get<Gallery>(K.gallery(id));

export async function galleryByToken(token: string): Promise<Gallery | null> {
  if (!/^[a-z0-9]{8,64}$/.test(token)) return null;
  const id = await kv.get<string>(K.token(token));
  return id ? getGallery(id) : null;
}

export async function createGallery(input: Partial<Gallery>): Promise<Gallery> {
  const g: Gallery = {
    id: rid(10),
    token: rid(24),
    title: clean(input.title, 120) || "Sin título",
    client: clean(input.client, 120),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || "")) ? String(input.date) : "",
    limit: Math.max(0, Math.min(9999, Number(input.limit) || 0)),
    createdAt: Date.now(),
    sent: null,
  };
  await kv.set(K.gallery(g.id), g);
  await kv.set(K.token(g.token), g.id);
  await kv.sadd(K.all, g.id);
  return g;
}

export async function updateGallery(id: string, patch: Partial<Gallery>): Promise<Gallery | null> {
  const g = await getGallery(id);
  if (!g) return null;
  if (patch.title !== undefined) g.title = clean(patch.title, 120) || g.title;
  if (patch.client !== undefined) g.client = clean(patch.client, 120);
  if (patch.date !== undefined) g.date = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.date)) ? String(patch.date) : "";
  if (patch.limit !== undefined) g.limit = Math.max(0, Math.min(9999, Number(patch.limit) || 0));
  await kv.set(K.gallery(id), g);
  return g;
}

export async function setSent(id: string, sent: Gallery["sent"]): Promise<void> {
  const g = await getGallery(id);
  if (!g) return;
  g.sent = sent;
  await kv.set(K.gallery(id), g);
}

export async function deleteGallery(id: string): Promise<void> {
  const g = await getGallery(id);
  if (!g) return;
  const ps = await listPhotos(id);
  await removeBlobs(ps.flatMap((p) => [p.full, p.th]));
  await kv.del(K.gallery(id), K.token(g.token), K.photos(id), K.picks(id));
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
    name: clean(input.name, 160) || "foto",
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
  const pick: Pick = { s, note: clean(note, 500), at: Date.now() };
  await kv.hset(K.picks(gid), pid, pick);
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

function clean(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}
