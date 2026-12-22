import { json } from "@/lib/http";
import { locationDirectory } from "@/lib/locations";

export const dynamic = "force-dynamic";

export async function GET() {
  return json(await locationDirectory());
}
