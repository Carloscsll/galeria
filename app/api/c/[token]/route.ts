import { galleryByToken, listPhotos, listPicks, publicGallery } from "@/lib/data";
import { fail, json } from "@/lib/http";

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const g = await galleryByToken((await params).token);
  if (!g) return fail("Galería no encontrada", 404);
  const [photos, picks] = await Promise.all([listPhotos(g.id), listPicks(g.id)]);
  return json({ gallery: publicGallery(g), photos, picks });
}
