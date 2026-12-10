// Almacenamiento: Upstash Redis en producción (Vercel Marketplace),
// memoria local si no hay credenciales (solo para desarrollo).
import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;

export const usingMemory = !redis;

type Mem = Map<string, unknown>;
const g = globalThis as unknown as { __ccmem?: Mem };
const mem: Mem = (g.__ccmem ||= new Map());

const clone = <T>(v: T): T => structuredClone(v);

export async function get<T>(k: string): Promise<T | null> {
  if (redis) {
    const v = await redis.get<string>(k);
    return v ? (JSON.parse(v) as T) : null;
  }
  return mem.has(k) ? clone(mem.get(k) as T) : null;
}

export async function set(k: string, v: unknown): Promise<void> {
  if (redis) await redis.set(k, JSON.stringify(v));
  else mem.set(k, clone(v));
}

export async function del(...ks: string[]): Promise<void> {
  if (!ks.length) return;
  if (redis) await redis.del(...ks);
  else ks.forEach((k) => mem.delete(k));
}

export async function hgetall<T>(k: string): Promise<Record<string, T>> {
  if (redis) {
    // Sin deserialización automática, Upstash devuelve la respuesta cruda de Redis:
    // una lista plana [campo, valor, campo, valor, …] (o un objeto en otras versiones).
    const r = (await redis.hgetall(k)) as unknown;
    const o: Record<string, T> = {};
    const put = (f: string, v: unknown) => {
      try {
        o[f] = (typeof v === "string" ? JSON.parse(v) : v) as T;
      } catch {
        console.error("Valor ilegible en", k, f);
      }
    };
    if (Array.isArray(r)) for (let i = 0; i + 1 < r.length; i += 2) put(String(r[i]), r[i + 1]);
    else if (r && typeof r === "object") for (const [f, v] of Object.entries(r)) put(f, v);
    return o;
  }
  return clone((mem.get(k) as Record<string, T>) || {});
}

export async function hset(k: string, f: string, v: unknown): Promise<void> {
  if (redis) await redis.hset(k, { [f]: JSON.stringify(v) });
  else {
    const h = (mem.get(k) as Record<string, unknown>) || {};
    h[f] = clone(v);
    mem.set(k, h);
  }
}

export async function hdel(k: string, ...fs: string[]): Promise<void> {
  if (!fs.length) return;
  if (redis) await redis.hdel(k, ...fs);
  else {
    const h = (mem.get(k) as Record<string, unknown>) || {};
    fs.forEach((f) => delete h[f]);
    mem.set(k, h);
  }
}

export async function sadd(k: string, m: string): Promise<void> {
  if (redis) await redis.sadd(k, m);
  else {
    const s = new Set((mem.get(k) as string[]) || []);
    s.add(m);
    mem.set(k, [...s]);
  }
}

export async function srem(k: string, m: string): Promise<void> {
  if (redis) await redis.srem(k, m);
  else mem.set(k, ((mem.get(k) as string[]) || []).filter((x) => x !== m));
}

export async function smembers(k: string): Promise<string[]> {
  if (redis) return (await redis.smembers(k)) as string[];
  return [...((mem.get(k) as string[]) || [])];
}

// Archivos de prueba en memoria (solo en desarrollo, sin Vercel Blob).
export const devBlobs: Map<string, { type: string; data: Buffer }> = ((globalThis as unknown as { __ccblob?: Map<string, { type: string; data: Buffer }> }).__ccblob ||= new Map());

/** Vercel Blob conectado (token clásico o el nuevo acceso por BLOB_STORE_ID + OIDC). */
export const blobEnabled = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
