import { deleteGallery, getGallery, lastActivity, listPhotos, listPicks, markSeen, updateGallery } from "@/lib/data";
import { body, fail, json, requireAdmin } from "@/lib/http";
import type { Gallery } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const gallery = await getGallery(id);
  if (!gallery) return fail("Galería no encontrada", 404);
  const [photos, picks] = await Promise.all([listPhotos(id), listPicks(id)]);
  gallery.activityAt = lastActivity(gallery, picks);
  return json({ gallery, photos, picks });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const b = await body<Partial<Gallery> & { seen?: boolean }>(req);
  if (!(await getGallery(id))) return fail("Galería no encontrada", 404);
  if (b.seen) await markSeen(id);
  const { seen: _seen, ...patch } = b;
  void _seen;
  const g = await updateGallery(id, patch);
  return g ? json({ gallery: g }) : fail("Galería no encontrada", 404);
}

export async function DELETE(_: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  await deleteGallery(id);
  return json({ ok: true });
}
