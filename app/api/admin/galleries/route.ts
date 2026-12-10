import { createGallery, deleteGallery, lastActivity, listGalleries, listPhotos, listPicks } from "@/lib/data";
import { body, fail, json, requireAdmin } from "@/lib/http";
import type { Gallery } from "@/lib/types";

export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  const gs = await listGalleries();
  const rows = await Promise.all(
    gs.map(async (g) => {
      const [ps, picks] = await Promise.all([listPhotos(g.id), listPicks(g.id)]);
      const vals = Object.values(picks);
      return {
        gallery: g,
        total: ps.length,
        in: vals.filter((p) => p.s === "in").length,
        out: vals.filter((p) => p.s === "out").length,
        comments: vals.filter((p) => p.note).length,
        cover: ps[0]?.th || "",
        activityAt: lastActivity(g, picks),
        hasNew: lastActivity(g, picks) > g.seenAt,
      };
    })
  );
  return json({ galleries: rows });
}

export async function POST(req: Request) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const g = await createGallery(await body<Partial<Gallery>>(req));
  return json({ gallery: g }, 201);
}

// Borrado en lote de galerías completas: { ids: string[] }
export async function DELETE(req: Request) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { ids } = await body<{ ids?: unknown }>(req);
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) return fail("Lista de galerías no válida");
  for (const id of new Set(ids.map(String))) await deleteGallery(id);
  return json({ deleted: ids.length });
}
