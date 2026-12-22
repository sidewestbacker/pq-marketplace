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

function mintCors(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "cache-control": "no-store",
    },
  });
}

function cashuError(detail: string, status = 400): Response {
  return mintCors({ detail, code: 10000 }, status);
}

export async function OPTIONS() {
  return mintCors({ ok: true });
}

function mintUrl(request: Request): string {
  const url = new URL(request.url);
  return `${url.origin}`;
}

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  try {
    if (path === "info") return mintCors(await mintInfo(mintUrl(request)));
    if (path === "keys") return mintCors(await mintKeys());
    if (path.startsWith("keys/")) return mintCors(await mintKeys(path.slice(5)));
    if (path === "keysets") return mintCors(await mintKeysets());
    const mintQuote = /^mint\/quote\/bolt11\/([^/]+)$/.exec(path);
    if (mintQuote) {
      const quote = await publicMintQuoteState(mintQuote[1]);
      return quote ? mintCors(quote) : cashuError("quote not found", 404);
    }
    const meltQuote = /^melt\/quote\/bolt11\/([^/]+)$/.exec(path);
    if (meltQuote) {
      const quote = await meltQuoteState(meltQuote[1]);
      return quote ? mintCors(quote) : cashuError("quote not found", 404);
    }
    return cashuError("not found", 404);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "mint_error";
    return cashuError(detail, detail === "quote_escrow_bound" ? 403 : 500);
  }
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  if (!(await allowRateDb(`mint:${clientKey(request)}`, 60, 60_000))) return cashuError("rate limited", 429);
  const path = (await context.params).path.join("/");
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return cashuError("invalid body");
  try {
    if (path === "mint/quote/bolt11") {
      return mintCors(await createMintQuote(Number(body.amount)));
    }
    if (path === "mint/bolt11") {
      return mintCors(await mintFromQuote(String(body.quote ?? ""), Array.isArray(body.outputs) ? body.outputs as never : []));
    }
    if (path === "melt/quote/bolt11") {
      return mintCors(await createMeltQuote(String(body.request ?? "")));
    }
    if (path === "melt/bolt11") {
      return mintCors(await meltFromQuote(
        String(body.quote ?? ""),
        Array.isArray(body.inputs) ? body.inputs as never : [],
        Array.isArray(body.outputs) ? body.outputs as never : [],
      ));
    }
    if (path === "swap") {
      return mintCors(await swapProofs(
        Array.isArray(body.inputs) ? body.inputs as never : [],
        Array.isArray(body.outputs) ? body.outputs as never : [],
      ));
    }
    if (path === "checkstate") {
      const ys = Array.isArray(body.Ys) ? body.Ys.map(String) : [];
      return mintCors(await checkProofState(ys));
    }
    if (path === "restore") {
      return mintCors(await restorePromises(Array.isArray(body.outputs) ? body.outputs as never : []));
    }
    return cashuError("not found", 404);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "mint_error";
    const status = detail === "quote_escrow_bound" ? 403
      : detail === "quote_issued" || detail === "quote_paid" || detail === "proof_spent" ? 409
      : 400;
    return cashuError(detail, status);
  }
}
