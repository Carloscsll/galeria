import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAdmin } from "@/lib/auth";
import { fail, json } from "@/lib/http";

// El navegador sube directo a Vercel Blob; aquí solo se autoriza la subida.
export async function POST(req: Request) {
  const b = (await req.json()) as HandleUploadBody;
  try {
    const res = await handleUpload({
      body: b,
      request: req,
      onBeforeGenerateToken: async () => {
        if (!(await isAdmin())) throw new Error("No autorizado");
        return {
          allowedContentTypes: ["image/jpeg"],
          maximumSizeInBytes: 25 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return json(res);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Error de subida", 400);
  }
}
