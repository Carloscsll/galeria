import { put } from "@vercel/blob";
import { addPhoto, deletePhotos, getGallery, rid } from "@/lib/data";
import { blobEnabled, devBlobs } from "@/lib/store";
import { body, fail, json, requireAdmin } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

const MAX = 4 * 1024 * 1024; // límite de cuerpo en funciones de Vercel: 4.5 MB

async function store(path: string, file: Blob): Promise<string> {
  if (blobEnabled) {
    const r = await put(path, file, { access: "public", addRandomSuffix: true, contentType: "image/jpeg" });
    return r.url;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Vercel Blob no está conectado al proyecto");
  const id = rid(12);
  devBlobs.set(id, { type: "image/jpeg", data: Buffer.from(await file.arrayBuffer()) });
  return "/api/dev-blob/" + id;
}

// Recibe la foto ya reducida en el navegador (versión grande + miniatura) y la guarda en Blob.
export async function POST(req: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  if (!(await getGallery(id))) return fail("Galería no encontrada", 404);
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return fail("La foto es demasiado grande o llegó incompleta", 413);
  }
  const full = fd.get("full"), th = fd.get("th");
  if (!(full instanceof Blob) || !(th instanceof Blob)) return fail("Faltan los archivos de la foto");
  if (full.size + th.size > MAX) return fail("La foto es demasiado grande", 413);
  if (!/^image\/jpeg$/.test(full.type) || !/^image\/jpeg$/.test(th.type)) return fail("Formato no válido");
  const name = String(fd.get("name") || "foto");
  const slug = String(fd.get("slug") || "foto").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60) || "foto";
  try {
    const base = `galerias/${id}/${slug}`;
    const [fullUrl, thUrl] = await Promise.all([store(base + ".jpg", full), store(base + "-th.jpg", th)]);
    const photo = await addPhoto(id, { name, full: fullUrl, th: thUrl, w: Number(fd.get("w")) || 0, h: Number(fd.get("h")) || 0 });
    return json({ photo }, 201);
  } catch (e) {
    console.error("Error al guardar la foto", e);
    return fail(e instanceof Error ? e.message : "No se pudo guardar la foto", 500);
  }
}

// Borrado en lote: { ids: string[] }
export async function DELETE(req: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id } = await params;
  const { ids } = await body<{ ids?: unknown }>(req);
  if (!Array.isArray(ids) || !ids.length || ids.length > 2000) return fail("Lista de fotos no válida");
  const n = await deletePhotos(id, ids.map(String));
  return json({ deleted: n });
}
