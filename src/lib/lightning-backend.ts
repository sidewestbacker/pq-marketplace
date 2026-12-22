export type LightningBackendKind = "lnbits" | "lnd" | "none";

export type CreatedInvoice = { bolt11: string; paymentHash: string };

function lnbitsUrl(): string {
  return process.env.LNBITS_URL?.trim().replace(/\/$/, "") ?? "";
}

function lnbitsKey(): string {
  return process.env.LNBITS_API_KEY?.trim() ?? "";
}

function lndUrl(): string {
  return process.env.LND_REST_URL?.trim().replace(/\/$/, "") ?? "";
}

function lndMacaroon(): string {
  return process.env.LND_MACAROON?.trim() ?? "";
}

export function lightningBackendKind(): LightningBackendKind {
  if (lnbitsUrl() && lnbitsKey()) return "lnbits";
  if (lndUrl() && lndMacaroon()) return "lnd";
  return "none";
}

export function lightningBackendReady(): boolean {
  return lightningBackendKind() !== "none";
}

function allowedBackendUrl(raw: string): URL {
  const url = new URL(raw);
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol === "https:") return url;
  if (url.protocol === "http:" && local && !(process.env.CURSOR_APP_ID ?? "").trim()) return url;
  throw new Error("invalid_lightning_backend");
}

async function lnbits(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const base = allowedBackendUrl(lnbitsUrl());
  const response = await fetch(new URL(path, base), {
    ...init,
    headers: {
      "content-type": "application/json",
      "X-Api-Key": lnbitsKey(),
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("lnbits_error");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

async function lnd(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const base = allowedBackendUrl(lndUrl());
  const response = await fetch(new URL(path, base), {
    ...init,
    headers: {
      "content-type": "application/json",
      "Grpc-Metadata-macaroon": lndMacaroon(),
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("lnd_error");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

export async function createBackendInvoice(amountSats: number, memo: string): Promise<CreatedInvoice> {
  const kind = lightningBackendKind();
  if (kind === "none") throw new Error("lightning_backend_missing");
  if (kind === "lnbits") {
    const created = await lnbits("/api/v1/payments", {
      method: "POST",
      body: JSON.stringify({ out: false, amount: amountSats, memo: memo.slice(0, 120), expiry: 900 }),
    });
    const bolt11 = typeof created.payment_request === "string" ? created.payment_request : "";
    const paymentHash = typeof created.payment_hash === "string" ? created.payment_hash : "";
    if (!bolt11 || !paymentHash) throw new Error("invoice_failed");
    return { bolt11, paymentHash };
  }
  const created = await lnd("/v1/invoices", {
    method: "POST",
    body: JSON.stringify({ value: String(amountSats), memo: memo.slice(0, 120), expiry: "900" }),
  });
  const bolt11 = typeof created.payment_request === "string" ? created.payment_request : "";
  const hash = typeof created.r_hash === "string" ? Buffer.from(created.r_hash, "base64").toString("hex") : "";
  if (!bolt11 || !hash) throw new Error("invoice_failed");
  return { bolt11, paymentHash: hash };
}

export async function backendInvoicePaid(paymentHash: string): Promise<boolean> {
  const kind = lightningBackendKind();
  if (kind === "none" || !paymentHash) return false;
  if (kind === "lnbits") {
    const info = await lnbits(`/api/v1/payments/${encodeURIComponent(paymentHash)}`);
    return info.paid === true;
  }
  const info = await lnd(`/v1/invoice/${paymentHash}`);
  return info.settled === true || info.state === "SETTLED";
}

export async function payBackendInvoice(bolt11: string): Promise<boolean> {
  const kind = lightningBackendKind();
  if (kind === "none") return false;
  if (kind === "lnbits") {
    const paid = await lnbits("/api/v1/payments", {
      method: "POST",
      body: JSON.stringify({ out: true, bolt11 }),
    });
    return paid.paid === true || typeof paid.payment_hash === "string";
  }
  const paid = await lnd("/v1/channels/transactions", {
    method: "POST",
    body: JSON.stringify({ payment_request: bolt11 }),
  });
  return !paid.payment_error;
}

export function bolt11AmountSats(invoice: string): number | null {
  const match = /^lnbc([0-9]+)([munp]?)1/i.exec(invoice.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = match[2].toLowerCase();
  const btc = unit === "m" ? amount / 1e3 : unit === "u" ? amount / 1e6 : unit === "n" ? amount / 1e9 : unit === "p" ? amount / 1e12 : amount;
  const sats = Math.round(btc * 100_000_000);
  return sats > 0 ? sats : null;
}
