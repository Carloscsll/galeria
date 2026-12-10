import { NextResponse } from "next/server";
import { isAdmin } from "./auth";

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export const fail = (msg: string, status = 400) => json({ error: msg }, status);

/** Devuelve una respuesta 401 si no hay sesión de fotógrafo. */
export async function requireAdmin(): Promise<NextResponse | null> {
  return (await isAdmin()) ? null : fail("No autorizado", 401);
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
