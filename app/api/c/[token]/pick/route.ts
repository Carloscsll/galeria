import { galleryByToken, setPick } from "@/lib/data";
import { body, fail, json } from "@/lib/http";
import type { PickState } from "@/lib/types";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const g = await galleryByToken((await params).token);
  if (!g) return fail("Galería no encontrada", 404);
  const b = await body<{ pid?: string; s?: string; note?: string }>(req);
  const s: PickState = b.s === "in" || b.s === "out" ? b.s : "";
  const pick = await setPick(g.id, String(b.pid || ""), s, String(b.note || ""));
  return pick ? json({ pick }) : fail("Foto no encontrada", 404);
}
