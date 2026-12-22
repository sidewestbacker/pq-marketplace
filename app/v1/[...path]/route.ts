import { allowRateDb, clientKey } from "@/lib/rate-limit";
import {
  checkProofState,
  createMeltQuote,
  createMintQuote,
  meltFromQuote,
  meltQuoteState,
  mintFromQuote,
  mintInfo,
  mintKeys,
  mintKeysets,
  publicMintQuoteState,
  restorePromises,
  swapProofs,
} from "@/lib/mint";

export const dynamic = "force-dynamic";

function mintCorsHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "cache-control": "no-store",
    vary: "Origin, Sec-Fetch-Site",
  };
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!origin || fetchSite === "cross-site") return headers;
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") return headers;
  try {
    const allowed = new URL(origin);
    const local = allowed.hostname === "127.0.0.1" || allowed.hostname === "localhost";
    if (allowed.protocol === "https:" || local) headers["access-control-allow-origin"] = allowed.origin;
  } catch {
    return headers;
  }
  return headers;
}

function mintCors(request: Request, data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: mintCorsHeaders(request) });
}

function cashuError(request: Request, detail: string, status = 400): Response {
  return mintCors(request, { detail, code: 10000 }, status);
}

export async function OPTIONS(request: Request) {
  return mintCors(request, { ok: true });
}

function mintUrl(request: Request): string {
  return new URL(request.url).origin;
}

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  try {
    if (path === "info") return mintCors(request, await mintInfo(mintUrl(request)));
    if (path === "keys") return mintCors(request, await mintKeys());
    if (path.startsWith("keys/")) return mintCors(request, await mintKeys(path.slice(5)));
    if (path === "keysets") return mintCors(request, await mintKeysets());
    const mintQuote = /^mint\/quote\/bolt11\/([^/]+)$/.exec(path);
    if (mintQuote) {
      const quote = await publicMintQuoteState(mintQuote[1]);
      return quote ? mintCors(request, quote) : cashuError(request, "quote not found", 404);
    }
    const meltQuote = /^melt\/quote\/bolt11\/([^/]+)$/.exec(path);
    if (meltQuote) {
      const quote = await meltQuoteState(meltQuote[1]);
      return quote ? mintCors(request, quote) : cashuError(request, "quote not found", 404);
    }
    return cashuError(request, "not found", 404);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "mint_error";
    return cashuError(request, detail, detail === "quote_escrow_bound" ? 403 : 500);
  }
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  if (!(await allowRateDb(`mint:${clientKey(request)}`, 60, 60_000))) return cashuError(request, "rate limited", 429);
  const path = (await context.params).path.join("/");
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return cashuError(request, "invalid body");
  try {
    if (path === "mint/quote/bolt11") {
      return mintCors(request, await createMintQuote(Number(body.amount)));
    }
    if (path === "mint/bolt11") {
      return mintCors(request, await mintFromQuote(String(body.quote ?? ""), Array.isArray(body.outputs) ? body.outputs as never : []));
    }
    if (path === "melt/quote/bolt11") {
      return mintCors(request, await createMeltQuote(String(body.request ?? "")));
    }
    if (path === "melt/bolt11") {
      return mintCors(request, await meltFromQuote(
        String(body.quote ?? ""),
        Array.isArray(body.inputs) ? body.inputs as never : [],
        Array.isArray(body.outputs) ? body.outputs as never : [],
      ));
    }
    if (path === "swap") {
      return mintCors(request, await swapProofs(
        Array.isArray(body.inputs) ? body.inputs as never : [],
        Array.isArray(body.outputs) ? body.outputs as never : [],
      ));
    }
    if (path === "checkstate") {
      const ys = Array.isArray(body.Ys) ? body.Ys.map(String) : [];
      return mintCors(request, await checkProofState(ys));
    }
    if (path === "restore") {
      return mintCors(request, await restorePromises(Array.isArray(body.outputs) ? body.outputs as never : []));
    }
    return cashuError(request, "not found", 404);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "mint_error";
    const status = detail === "quote_escrow_bound" ? 403
      : detail === "quote_issued" || detail === "quote_paid" || detail === "proof_spent" ? 409
      : 400;
    return cashuError(request, detail, status);
  }
}
