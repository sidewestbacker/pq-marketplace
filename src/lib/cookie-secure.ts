import { headers } from "next/headers";

export async function cookieSecure(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return true;
  const jar = await headers();
  const forwarded = (jar.get("x-forwarded-proto") ?? "").split(",")[0]?.trim().toLowerCase();
  if (forwarded === "https") return true;
  const origin = jar.get("origin") ?? jar.get("referer") ?? "";
  return origin.startsWith("https://");
}
