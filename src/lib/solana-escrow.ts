import { Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

export type EscrowKeyStatus = "LIVE" | "AWAITING_KEY";

function invalidKey(): never {
  throw new Error("invalid_escrow_key");
}

export function isSolanaPublicKey(value: string): boolean {
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}

export function parseEscrowSecret(raw: string): Uint8Array {
  const value = raw.trim();
  if (!value) invalidKey();
  try {
    if (value.startsWith("[")) {
      const parsed = JSON.parse(value) as unknown;
      if (!Array.isArray(parsed) || (parsed.length !== 64 && parsed.length !== 32)) invalidKey();
      if (parsed.some((item) => !Number.isInteger(item) || Number(item) < 0 || Number(item) > 255)) invalidKey();
      return Uint8Array.from(parsed as number[]);
    }
    if (/^[0-9a-fA-F]+$/.test(value) && (value.length === 128 || value.length === 64)) {
      const bytes = Uint8Array.from(Buffer.from(value, "hex"));
      if (bytes.length !== 64 && bytes.length !== 32) invalidKey();
      return bytes;
    }
    const decoded = bs58.decode(value);
    if (decoded.length !== 64 && decoded.length !== 32) invalidKey();
    return decoded;
  } catch (error) {
    if (error instanceof Error && error.message === "invalid_escrow_key") throw error;
    invalidKey();
  }
}

export async function keypairFromSecret(secret: Uint8Array): Promise<Keypair> {
  if (secret.length === 64) return Keypair.fromSecretKey(secret);
  if (secret.length === 32) return Keypair.fromSeed(secret);
  invalidKey();
}

export function escrowSecretConfigured(): boolean {
  return Boolean(process.env.SOLANA_ESCROW_PRIVATE_KEY?.trim());
}

export async function liveEscrowKeypair(): Promise<Keypair | null> {
  const raw = process.env.SOLANA_ESCROW_PRIVATE_KEY?.trim() ?? "";
  if (!raw) return null;
  return keypairFromSecret(parseEscrowSecret(raw));
}

export async function liveEscrowPublicKey(): Promise<string | null> {
  try {
    const keypair = await liveEscrowKeypair();
    return keypair?.publicKey.toBase58() ?? null;
  } catch {
    return null;
  }
}

export async function escrowKeyStatus(): Promise<EscrowKeyStatus> {
  return (await liveEscrowPublicKey()) ? "LIVE" : "AWAITING_KEY";
}

export function configuredSolanaAddress(name: "SOLANA_FEE_WALLET_ADDRESS" | "SOLANA_DEV_FUND_WALLET_ADDRESS"): string | null {
  const value = process.env[name]?.trim() ?? "";
  return value && isSolanaPublicKey(value) ? value : null;
}

export function solscanTxUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}`;
}
