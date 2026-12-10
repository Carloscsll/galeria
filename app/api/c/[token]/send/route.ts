import { galleryByToken, listPicks, setSent } from "@/lib/data";
import { body, fail, json } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const g = await galleryByToken((await params).token);
  if (!g) return fail("Galería no encontrada", 404);
  const { msg } = await body<{ msg?: string }>(req);
  const n = Object.values(await listPicks(g.id)).filter((p) => p.s === "in").length;
  const sent = { at: Date.now(), n, msg: String(msg || "").trim().slice(0, 1000) };
  await setSent(g.id, sent);
  return json({ sent });
}
