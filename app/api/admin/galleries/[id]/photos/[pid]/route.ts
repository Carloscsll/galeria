import { deletePhoto } from "@/lib/data";
import { json, requireAdmin } from "@/lib/http";

type Ctx = { params: Promise<{ id: string; pid: string }> };

export async function DELETE(_: Request, { params }: Ctx) {
  const deny = await requireAdmin();
  if (deny) return deny;
  const { id, pid } = await params;
  await deletePhoto(id, pid);
  return json({ ok: true });
}
