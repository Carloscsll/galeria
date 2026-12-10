"use client";
import type { Photo, Pick } from "./types";

export const BRAND = "Carlos Casillas Fotografía";

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback =
      res.status === 413 ? "La foto es demasiado grande" :
      res.status >= 500 ? "Error del servidor (" + res.status + "). Intenta de nuevo en un momento." :
      "Error " + res.status;
    throw Object.assign(new Error(data.error || fallback), { status: res.status });
  }
  return data as T;
}

export function fmtDate(d: string): string {
  const [y, m, dd] = (d || "").split("-").map(Number);
  if (!y) return "";
  return new Date(y, m - 1, dd).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

export const fmtAt = (t?: number) =>
  t ? new Date(t).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";

export function tally(photos: Photo[], picks: Record<string, Pick>) {
  let i = 0, o = 0;
  for (const p of photos) {
    const s = picks[p.id]?.s;
    if (s === "in") i++;
    else if (s === "out") o++;
  }
  return { t: photos.length, i, o, r: photos.length - i - o };
}

/** Reduce la foto en el navegador (y opcionalmente añade marca de agua). */
export async function resize(file: File, max: number, quality: number, mark: boolean, maxBytes = 3_200_000) {
  const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
  const r = Math.min(1, max / Math.max(bm.width, bm.height));
  const w = Math.round(bm.width * r), h = Math.round(bm.height * r);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.drawImage(bm, 0, 0, w, h);
  bm.close();
  if (mark) {
    await document.fonts.ready;
    const fam = getComputedStyle(document.documentElement).getPropertyValue("--serif").trim() || "Georgia, serif";
    const fs = Math.max(14, Math.round(w * 0.028));
    x.font = `500 ${fs}px ${fam}`;
    x.textAlign = "right";
    x.textBaseline = "bottom";
    x.shadowColor = "rgba(0,0,0,.35)";
    x.shadowBlur = fs / 3;
    x.fillStyle = "rgba(255,255,255,.75)";
    x.fillText(BRAND, w - fs, h - fs * 0.8);
  }
  const enc = (q: number) =>
    new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo procesar la imagen"))), "image/jpeg", q));
  let q = quality, blob = await enc(q);
  while (blob.size > maxBytes && q > 0.5) blob = await enc((q -= 0.08));
  return { blob, w, h };
}

export const baseName = (n: string) => n.replace(/\.[^.]+$/, "");
export const slug = (n: string) =>
  baseName(n).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "foto";
