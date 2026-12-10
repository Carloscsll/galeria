import crypto from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "cc_admin";

function secret(): string {
  return process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "solo-desarrollo";
}

function sessionValue(): string {
  // Cambiar ADMIN_PASSWORD o SESSION_SECRET cierra todas las sesiones.
  return crypto.createHmac("sha256", secret()).update("admin-v1:" + (process.env.ADMIN_PASSWORD || "")).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/** Contraseña configurada; en desarrollo sin variable, "admin". */
export function adminPassword(): string {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  return process.env.NODE_ENV === "production" ? "" : "admin";
}

export function checkPassword(p: string): boolean {
  const real = adminPassword();
  return !!real && safeEqual(p, real);
}

export async function isAdmin(): Promise<boolean> {
  const c = (await cookies()).get(COOKIE)?.value;
  return !!c && !!adminPassword() && safeEqual(c, sessionValue());
}

export async function startSession(): Promise<void> {
  (await cookies()).set(COOKIE, sessionValue(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
