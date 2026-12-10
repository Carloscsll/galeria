import { devBlobs } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = devBlobs.get((await params).id);
  if (!b) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(b.data), { headers: { "Content-Type": b.type, "Cache-Control": "private, max-age=3600" } });
}
