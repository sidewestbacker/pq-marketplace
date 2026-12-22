import bs58 from "bs58";
import { solanaRpc } from "./chain-balances";

type Rpc = (method: string, params: unknown[]) => Promise<unknown>;

async function rpcCall(url: string, method: string, params: unknown[]): Promise<unknown> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "post-quantum-marketplace" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        if ((response.status === 429 || response.status >= 500) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        throw new Error(`rpc_http_${response.status}`);
      }
      const json = (await response.json()) as { result?: unknown; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message || "rpc_error");
      return json.result;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("rpc_error");
}

async function spotUsd(symbol: "BTC" | "SOL"): Promise<number> {
  const response = await fetch(`https://api.coinbase.com/v2/prices/${symbol}-USD/spot`, {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("rate_unavailable");
  const body = (await response.json()) as { data?: { amount?: string } };
  const amount = Number(body.data?.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("rate_unavailable");
  return amount;
}

function scaled(amount: number): bigint {
  return BigInt(Math.round(amount * 1e8));
}

export function chainAmountFromSats(sats: number, btcUsd: number, assetUsd: number, decimals: number): bigint {
  if (!Number.isInteger(sats) || sats <= 0) throw new Error("invalid_amount");
  const asset = scaled(assetUsd);
  if (asset <= 0n) throw new Error("rate_unavailable");
  const numerator = BigInt(sats) * scaled(btcUsd) * 10n ** BigInt(decimals);
  const denominator = 100_000_000n * asset;
  const amount = (numerator + denominator - 1n) / denominator;
  if (amount <= 0n) throw new Error("invalid_amount");
  return amount;
}

export async function quoteChainAmounts(priceSats: number): Promise<{ solanaLamports: string }> {
  const [btcUsd, solUsd] = await Promise.all([spotUsd("BTC"), spotUsd("SOL")]);
  return {
    solanaLamports: chainAmountFromSats(priceSats, btcUsd, solUsd, 9).toString(),
  };
}

export async function solSplitForSats(priceSats: number, feeSats: number, devSats: number): Promise<{ totalSol: string; sellerSol: string; feeSol: string; devSol: string; ownerSol: string } | null> {
  if (!Number.isInteger(priceSats) || priceSats <= 0) return null;
  const quote = await quoteChainAmounts(priceSats);
  const parts = splitLamports(BigInt(quote.solanaLamports), feeSats, priceSats, devSats);
  const show = (value: bigint) => (value > 0n ? formatChainAmount(value.toString(), 9) : "0");
  return {
    totalSol: formatChainAmount(quote.solanaLamports, 9),
    sellerSol: show(parts.sellerLamports),
    feeSol: show(parts.feeLamports),
    devSol: show(parts.devLamports),
    ownerSol: show(parts.ownerLamports),
  };
}

export function formatChainAmount(raw: string, decimals: number): string {
  const value = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

const MEMO_PROGRAMS = new Set([
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
  "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
]);

type SolanaAccountKey = string | { pubkey?: string };
type SolanaInstruction = {
  program?: string;
  programId?: string;
  parsed?: unknown;
  data?: string;
};

export type SolanaPaymentTx = {
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    innerInstructions?: Array<{ instructions?: SolanaInstruction[] }> | null;
  } | null;
  transaction?: {
    message?: {
      accountKeys?: SolanaAccountKey[];
      instructions?: SolanaInstruction[];
    };
  };
};

function accountKey(key: SolanaAccountKey | undefined): string {
  if (!key) return "";
  return typeof key === "string" ? key : key.pubkey ?? "";
}

function instructionList(tx: SolanaPaymentTx): SolanaInstruction[] {
  const outer = tx.transaction?.message?.instructions ?? [];
  const inner = (tx.meta?.innerInstructions ?? []).flatMap((group) => group.instructions ?? []);
  return [...outer, ...inner];
}

export function solanaMemoTexts(tx: SolanaPaymentTx | null): string[] {
  if (!tx) return [];
  const texts: string[] = [];
  for (const instruction of instructionList(tx)) {
    const programId = instruction.programId ?? "";
    const isMemo = instruction.program === "spl-memo" || MEMO_PROGRAMS.has(programId);
    if (!isMemo) continue;
    if (typeof instruction.parsed === "string" && instruction.parsed) texts.push(instruction.parsed);
    else if (instruction.parsed && typeof instruction.parsed === "object" && "memo" in instruction.parsed) {
      const memo = (instruction.parsed as { memo?: unknown }).memo;
      if (typeof memo === "string" && memo) texts.push(memo);
    } else if (typeof instruction.data === "string" && instruction.data) {
      try {
        const decoded = new TextDecoder().decode(bs58.decode(instruction.data)).trim();
        if (decoded) texts.push(decoded);
      } catch {
        // ignore non-base58 memo data
      }
    }
  }
  return texts;
}

export function solanaHasReference(tx: SolanaPaymentTx | null, reference: string): boolean {
  if (!tx || !reference) return false;
  return (tx.transaction?.message?.accountKeys ?? []).some((key) => accountKey(key) === reference);
}

export function solanaCreditLamports(
  tx: {
    meta?: { err?: unknown; preBalances?: number[]; postBalances?: number[] } | null;
    transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }> } };
  } | null,
  escrowAddress: string,
): bigint {
  if (!tx || tx.meta?.err) return 0n;
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const index = keys.findIndex((key) => (typeof key === "string" ? key : key.pubkey) === escrowAddress);
  if (index < 0) return 0n;
  const before = tx.meta?.preBalances?.[index];
  const after = tx.meta?.postBalances?.[index];
  if (!Number.isFinite(before) || !Number.isFinite(after)) return 0n;
  const delta = BigInt(Math.trunc(Number(after))) - BigInt(Math.trunc(Number(before)));
  return delta > 0n ? delta : 0n;
}

export function splitLamports(totalLamports: bigint, feeSats: number, priceSats: number, devSats = 0): { sellerLamports: bigint; feeLamports: bigint; devLamports: bigint; ownerLamports: bigint } {
  const price = BigInt(Math.max(1, priceSats));
  const feeLamports = (totalLamports * BigInt(Math.max(0, feeSats))) / price;
  const devLamports = (totalLamports * BigInt(Math.max(0, devSats))) / price;
  const ownerLamports = feeLamports + devLamports;
  return { sellerLamports: totalLamports - ownerLamports, feeLamports, devLamports, ownerLamports };
}

export async function verifySolanaEscrowPayment(
  signature: string,
  expected: {
    escrowAddress: string;
    adminAddress: string;
    devAddress?: string;
    sellerLamports: bigint;
    feeLamports: bigint;
    devLamports?: bigint;
    totalLamports: bigint;
    reference: string;
    memo: string;
    notBeforeMs: number;
  },
  rpc: Rpc = (method, params) => rpcCall(solanaRpc(), method, params),
): Promise<"split" | "full" | null> {
  try {
    if (!expected.escrowAddress || !expected.adminAddress || !expected.reference || !expected.memo || expected.totalLamports <= 0n) return null;
    const statuses = (await rpc("getSignatureStatuses", [[signature], { searchTransactionHistory: true }])) as {
      value?: Array<{ err?: unknown; confirmationStatus?: string | null } | null>;
    };
    const status = statuses?.value?.[0];
    if (!status || status.err) return null;
    if (status.confirmationStatus !== "confirmed" && status.confirmationStatus !== "finalized") return null;
    const tx = (await rpc("getTransaction", [
      signature,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
    ])) as SolanaPaymentTx | null;
    if (!tx || tx.meta?.err) return null;
    if (!Number.isFinite(tx.blockTime) || Number(tx.blockTime) < Math.floor(expected.notBeforeMs / 1000) - 120) return null;
    if (!solanaHasReference(tx, expected.reference)) return null;
    if (!solanaMemoTexts(tx).includes(expected.memo)) return null;
    const escrowCredit = solanaCreditLamports(tx, expected.escrowAddress);
    const adminCredit = solanaCreditLamports(tx, expected.adminAddress);
    const devAddress = expected.devAddress && expected.devAddress !== expected.adminAddress ? expected.devAddress : expected.adminAddress;
    const devCredit = solanaCreditLamports(tx, devAddress);
    const devLamports = expected.devLamports ?? 0n;
    const ownerLamports = expected.feeLamports + devLamports;
    const splitPaid = devAddress === expected.adminAddress
      ? adminCredit >= ownerLamports
      : adminCredit >= expected.feeLamports && devCredit >= devLamports;
    if (escrowCredit >= expected.sellerLamports && splitPaid && ownerLamports > 0n) return "split";
    if (escrowCredit >= expected.totalLamports) return "full";
    return null;
  } catch {
    return null;
  }
}

export async function verifySolanaPayment(
  signature: string,
  expected: {
    recipient: string;
    lamports: bigint;
    reference: string;
    memo: string;
    notBeforeMs: number;
  },
  rpc: Rpc = (method, params) => rpcCall(solanaRpc(), method, params),
): Promise<boolean> {
  try {
    if (!expected.recipient || !expected.reference || !expected.memo || expected.lamports <= 0n) return false;
    const statuses = (await rpc("getSignatureStatuses", [[signature], { searchTransactionHistory: true }])) as {
      value?: Array<{ err?: unknown; confirmationStatus?: string | null } | null>;
    };
    const status = statuses?.value?.[0];
    if (!status || status.err) return false;
    if (status.confirmationStatus !== "confirmed" && status.confirmationStatus !== "finalized") return false;
    const tx = (await rpc("getTransaction", [
      signature,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
    ])) as SolanaPaymentTx | null;
    if (!tx || tx.meta?.err) return false;
    if (!Number.isFinite(tx.blockTime) || Number(tx.blockTime) < Math.floor(expected.notBeforeMs / 1000) - 120) return false;
    if (solanaCreditLamports(tx, expected.recipient) < expected.lamports) return false;
    if (!solanaHasReference(tx, expected.reference)) return false;
    return solanaMemoTexts(tx).includes(expected.memo);
  } catch {
    return false;
  }
}

export function solanaPayUri(address: string, amountSol: string, label: string, memo: string, reference: string): string {
  const params = new URLSearchParams();
  params.set("amount", amountSol);
  params.set("reference", reference);
  params.set("label", label);
  params.set("memo", memo);
  return `solana:${address}?${params.toString()}`;
}
