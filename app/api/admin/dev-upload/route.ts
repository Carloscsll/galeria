import { rid } from "@/lib/data";
import { devBlobs } from "@/lib/store";
import { fail, json, requireAdmin } from "@/lib/http";

// Solo para desarrollo local sin BLOB_READ_WRITE_TOKEN.
export async function POST(req: Request) {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.NODE_ENV === "production") return fail("No disponible", 404);
  const deny = await requireAdmin();
  if (deny) return deny;
  const f = (await req.formData()).get("file");
  if (!(f instanceof Blob)) return fail("Falta el archivo");
  const id = rid(12);
  devBlobs.set(id, { type: f.type || "image/jpeg", data: Buffer.from(await f.arrayBuffer()) });
  return json({ url: "/api/dev-blob/" + id });
}
