import { checkPassword, startSession, endSession } from "@/lib/auth";
import { body, fail, json } from "@/lib/http";

export async function POST(req: Request) {
  const { password } = await body<{ password?: string }>(req);
  await new Promise((r) => setTimeout(r, 400)); // frena intentos por fuerza bruta
  if (!checkPassword(String(password || ""))) return fail("Contraseña incorrecta", 401);
  await startSession();
  return json({ ok: true });
}

export async function DELETE() {
  await endSession();
  return json({ ok: true });
}
