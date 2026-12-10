import { isAdmin, adminPassword } from "@/lib/auth";
import { blobEnabled, usingMemory } from "@/lib/store";
import { json } from "@/lib/http";

export async function GET() {
  return json({
    admin: await isAdmin(),
    configured: !!adminPassword(),
    devBlob: !blobEnabled,
    memory: usingMemory,
  });
}
