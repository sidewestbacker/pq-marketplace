import { isResponse, json, readBody, requireUser } from "@/lib/http";

export const dynamic = "force-dynamic";

function detectImage(buffer: Buffer): "jpeg" | "png" | "webp" | null {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpeg";
  if (buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "png";
  if (buffer.length > 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(request).catch(() => null);
  const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl : "";
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return json({ error: "invalid_image" }, 400);
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 32 || buffer.length > 320_000) return json({ error: "image_too_large" }, 400);
  const kind = detectImage(buffer);
  if (!kind) return json({ error: "invalid_image" }, 400);
  return json({ photoUrl: `data:image/${kind};base64,${buffer.toString("base64")}` });
}
