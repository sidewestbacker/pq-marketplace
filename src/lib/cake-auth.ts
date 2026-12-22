import { secp256k1 } from "@noble/curves/secp256k1";
import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import { keccak_256 } from "@noble/hashes/sha3";
import { ripemd160 } from "@noble/hashes/legacy";
import bs58 from "bs58";
import { PublicKey } from "@solana/web3.js";
import { encodeSegwitP2WPKH } from "./bech32";

export type CakeAuthChain = "btc" | "evm" | "solana";

export function isCakeAuthChain(value: unknown): value is CakeAuthChain {
  return value === "btc" || value === "evm" || value === "solana";
}

export function normalizeCakeAddress(chain: CakeAuthChain, raw: string): { address: string } | { error: string } {
  const value = raw.trim().replace(/^(bitcoin:|ethereum:|solana:)/i, "").split("?")[0]?.trim() ?? "";
  if (!value) return { error: "invalid_address" };

  if (chain === "btc") {
    if (/^bc1p[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{30,87}$/i.test(value)) {
      return { error: "btc_taproot_unsupported" };
    }
    if (/^bc1q[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{25,87}$/i.test(value)) {
      return { address: value.toLowerCase() };
    }
    if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value)) {
      return { address: value };
    }
    return { error: "invalid_btc_address" };
  }

  if (chain === "evm") {
    if (!/^0x[a-fA-F0-9]{40}$/.test(value)) return { error: "invalid_evm_address" };
    return { address: value.toLowerCase() };
  }

  try {
    const pk = new PublicKey(value);
    return { address: pk.toBase58() };
  } catch {
    return { error: "invalid_solana_address" };
  }
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function varint(n: number): Uint8Array {
  if (n < 0xfd) return Uint8Array.of(n);
  if (n <= 0xffff) return Uint8Array.of(0xfd, n & 0xff, (n >> 8) & 0xff);
  return Uint8Array.of(0xfe, n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff);
}

function hash160(bytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(bytes));
}

function base58CheckEncode(version: number, payload: Uint8Array): string {
  const body = concatBytes(Uint8Array.of(version), payload);
  const checksum = sha256(sha256(body)).slice(0, 4);
  return bs58.encode(concatBytes(body, checksum));
}

function verifyBitcoinMessage(address: string, message: string, signatureB64: string): boolean {
  try {
    const sigBuf = Buffer.from(signatureB64.trim(), "base64");
    if (sigBuf.length !== 65) return false;
    const header = sigBuf[0];
    if (header < 27 || header > 42) return false;
    const recId = (header - 27) & 3;
    const compressed = header >= 31;

    const prefix = new TextEncoder().encode("\x18Bitcoin Signed Message:\n");
    const msgBytes = new TextEncoder().encode(message);
    const full = concatBytes(prefix, varint(msgBytes.length), msgBytes);
    const msgHash = sha256(sha256(full));

    const sig = secp256k1.Signature.fromCompact(sigBuf.subarray(1, 65)).addRecoveryBit(recId);
    const point = sig.recoverPublicKey(msgHash);
    const pubkey = point.toRawBytes(compressed);
    const pubkeyHash = hash160(pubkey);

    // Derive all standard Bitcoin address formats for the recovered key so Electrum/Cake Wallet header variants verify cleanly
    const p2pkh = base58CheckEncode(0x00, pubkeyHash);
    if (address === p2pkh) return true;

    if (compressed) {
      const redeemScript = concatBytes(Uint8Array.of(0x00, 0x14), pubkeyHash);
      const p2sh = base58CheckEncode(0x05, hash160(redeemScript));
      if (address === p2sh) return true;

      const bech32Addr = encodeSegwitP2WPKH("bc", pubkeyHash);
      if (address.toLowerCase() === bech32Addr.toLowerCase()) return true;
    }

    return false;
  } catch {
    return false;
  }
}

function verifyEvmMessage(address: string, message: string, signatureHex: string): boolean {
  try {
    const clean = signatureHex.trim().replace(/^0x/i, "");
    if (!/^[0-9a-fA-F]{130}$/.test(clean)) return false;
    const sigBytes = Buffer.from(clean, "hex");
    let v = sigBytes[64];
    if (v >= 27) v -= 27;
    if (v !== 0 && v !== 1) return false;

    const msgBytes = new TextEncoder().encode(message);
    const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
    const msgHash = keccak_256(concatBytes(prefix, msgBytes));

    const sig = secp256k1.Signature.fromCompact(sigBytes.subarray(0, 64)).addRecoveryBit(v);
    const uncompressed = sig.recoverPublicKey(msgHash).toRawBytes(false);
    const addrBytes = keccak_256(uncompressed.subarray(1)).subarray(-20);
    const recovered = "0x" + Buffer.from(addrBytes).toString("hex");
    return recovered.toLowerCase() === address.toLowerCase();
  } catch {
    return false;
  }
}

function decodeSolanaSignature(signature: string): Uint8Array | null {
  const clean = signature.trim();
  if (!clean) return null;
  // Base58 (standard Solana / Cake Wallet)
  try {
    const b58 = bs58.decode(clean);
    if (b58.length === 64) return b58;
  } catch {
    // try other encodings
  }
  // Hex (128 hex chars, optional 0x)
  const hex = clean.replace(/^0x/i, "");
  if (/^[0-9a-fA-F]{128}$/.test(hex)) {
    return Uint8Array.from(Buffer.from(hex, "hex"));
  }
  // Base64
  try {
    const b64 = Buffer.from(clean, "base64");
    if (b64.length === 64) return Uint8Array.from(b64);
  } catch {
    // ignore
  }
  return null;
}

function verifySolanaMessage(address: string, message: string, signature: string): boolean {
  try {
    const sigBytes = decodeSolanaSignature(signature);
    if (!sigBytes) return false;
    const pubkeyBytes = new PublicKey(address).toBytes();
    const msgBytes = new TextEncoder().encode(message);
    return ed25519.verify(sigBytes, msgBytes, pubkeyBytes);
  } catch {
    return false;
  }
}

export function verifyCakeSignature(chain: CakeAuthChain, address: string, message: string, signature: string): boolean {
  if (!address || !message || !signature.trim()) return false;
  if (chain === "btc") return verifyBitcoinMessage(address, message, signature);
  if (chain === "evm") return verifyEvmMessage(address, message, signature);
  if (chain === "solana") return verifySolanaMessage(address, message, signature);
  return false;
}
