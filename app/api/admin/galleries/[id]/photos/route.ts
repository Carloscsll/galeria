import { addPhoto, getGallery } from "@/lib/data";
import { body, fail, json, requireAdmin } from "@/lib/http";
import type { Photo } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const okUrl = (u: unknown) => typeof u === "string" && (u.startsWith("https://") || u.startsWith("/api/dev-blob/"));

export async function POST(req: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  if (!(await getGallery(id))) return fail("Galería no encontrada", 404);
  const b = await body<Partial<Photo>>(req);
  if (!okUrl(b.full) || !okUrl(b.th)) return fail("Faltan las URLs de la foto");
  return json({ photo: await addPhoto(id, b) }, 201);
}
