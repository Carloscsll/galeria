import { createGallery, listGalleries, listPhotos, listPicks } from "@/lib/data";
import { body, json, requireAdmin } from "@/lib/http";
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
        cover: ps[0]?.th || "",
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
