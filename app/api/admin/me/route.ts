import { isAdmin, adminPassword } from "@/lib/auth";
import { usingMemory } from "@/lib/store";
import { json } from "@/lib/http";

export async function GET() {
  return json({
    admin: await isAdmin(),
    configured: !!adminPassword(),
    devBlob: !process.env.BLOB_READ_WRITE_TOKEN,
    memory: usingMemory,
  });
}
