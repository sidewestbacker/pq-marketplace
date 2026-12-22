import dns from "node:dns/promises";
import net from "node:net";
import { encodeLnurl } from "./bech32";
import { isLightningAddress } from "./validate";

function isPrivateIp(ip: string): boolean {
  if (net.isIP(ip) === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0 || a >= 224) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const normalized = ip.toLowerCase();
  return (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80") ||
    normalized.startsWith("::ffff:127.") ||
    normalized.startsWith("::ffff:10.") ||
    normalized.startsWith("::ffff:192.168.")
  );
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("blocked host");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("blocked host");
    return;
  }
  const records = await dns.lookup(host, { all: true });
  if (records.length === 0 || records.some((record) => isPrivateIp(record.address))) {
    throw new Error("blocked host");
  }
}

async function safeJson(url: string): Promise<Record<string, unknown>> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("invalid url");
  }
  await assertPublicHost(parsed.hostname);
  const response = await fetch(parsed, {
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    headers: { accept: "application/json" },
  });
  if (response.status >= 300 && response.status < 400) throw new Error("redirect blocked");
  if (!response.ok) throw new Error("lnurl http error");
  const text = await response.text();
  if (text.length > 20_000) throw new Error("response too large");
  return JSON.parse(text) as Record<string, unknown>;
}

export type LightningQuote = {
  mode: "bolt11" | "lnurl" | "address" | "uri";
  qrPayload: string;
  copy: string;
  deepLink: string;
  invoice: string | null;
  note: string;
};

function fallbackAddress(address: string, reason: string): LightningQuote {
  const [name, domain] = address.split("@");
  const wellKnown = `https://${domain}/.well-known/lnurlp/${name}`;
  const lnurl = encodeLnurl(wellKnown);
  return {
    mode: "lnurl",
    qrPayload: lnurl,
    copy: lnurl,
    deepLink: `lightning:${address}`,
    invoice: null,
    note: reason,
  };
}

export async function quoteLightning(input: {
  lightningAddress?: string | null;
  paymentUri?: string | null;
  amountSats: number;
  demo: boolean;
}): Promise<LightningQuote> {
  const uri = input.paymentUri?.trim() ?? "";
  if (uri) {
    const normalized = uri.replace(/^lightning:/i, "");
    return {
      mode: "uri",
      qrPayload: normalized.toUpperCase().startsWith("LN") ? normalized.toUpperCase() : uri,
      copy: uri,
      deepLink: uri.startsWith("lightning:") ? uri : `lightning:${normalized}`,
      invoice: normalized.toLowerCase().startsWith("lnbc") ? normalized : null,
      note: "manual",
    };
  }

  const address = input.lightningAddress?.trim().toLowerCase() ?? "";
  if (!isLightningAddress(address)) {
    return {
      mode: "address",
      qrPayload: "lightning:pay@bey.cash",
      copy: "pay@bey.cash",
      deepLink: "lightning:pay@bey.cash",
      invoice: null,
      note: "missing",
    };
  }

  if (input.demo) {
    return fallbackAddress(address, "demo");
  }

  try {
    const [name, domain] = address.split("@");
    const meta = await safeJson(`https://${domain}/.well-known/lnurlp/${encodeURIComponent(name)}`);
    const callback = typeof meta.callback === "string" ? meta.callback : "";
    const min = Number(meta.minSendable ?? 1000);
    const max = Number(meta.maxSendable ?? 0);
    const msats = input.amountSats * 1000;
    if (!callback || msats < min || (max > 0 && msats > max)) {
      return fallbackAddress(address, "amount");
    }
    const callbackUrl = new URL(callback);
    callbackUrl.searchParams.set("amount", String(msats));
    const invoice = await safeJson(callbackUrl.toString());
    const pr = typeof invoice.pr === "string" ? invoice.pr : "";
    if (!/^lnbc[0-9a-z]+$/i.test(pr)) return fallbackAddress(address, "invoice");
    const upper = pr.toUpperCase();
    return {
      mode: "bolt11",
      qrPayload: upper,
      copy: pr,
      deepLink: `lightning:${upper}`,
      invoice: pr,
      note: "live",
    };
  } catch {
    return fallbackAddress(address, "offline");
  }
}
