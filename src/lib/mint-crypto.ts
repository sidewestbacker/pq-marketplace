import { secp256k1 } from "@noble/curves/secp256k1";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

function bytesToNumberBE(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  return value;
}

const Point = secp256k1.ProjectivePoint;
const ORDER = secp256k1.CURVE.n;
const DOMAIN = new TextEncoder().encode("Secp256k1_HashToCurve_Cashu_");

export const MINT_AMOUNTS = Array.from({ length: 26 }, (_, index) => 2 ** index);

export type MintKey = { amount: number; privateKey: bigint; publicKey: string };

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function le32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

export function hashToCurve(secret: string): typeof Point.BASE {
  const message = new TextEncoder().encode(secret);
  const msgToHash = sha256(concatBytes(DOMAIN, message));
  for (let counter = 0; counter < 2 ** 16; counter += 1) {
    const digest = sha256(concatBytes(msgToHash, le32(counter)));
    try {
      return Point.fromHex(concatBytes(Uint8Array.of(0x02), digest));
    } catch {
      // Try the next counter until the digest is a valid x-coordinate.
    }
  }
  throw new Error("hash_to_curve failed");
}

export function pointHex(point: typeof Point.BASE): string {
  return bytesToHex(point.toRawBytes(true));
}

export function parsePoint(hex: string): typeof Point.BASE {
  if (!/^0[23][0-9a-f]{64}$/i.test(hex)) throw new Error("invalid_point");
  return Point.fromHex(hex.toLowerCase());
}

export function deriveMintKeys(seed: Uint8Array): MintKey[] {
  return MINT_AMOUNTS.map((amount) => {
    let counter = 0;
    while (counter < 1000) {
      const material = sha256(concatBytes(seed, new TextEncoder().encode(`pq-mint:${amount}:${counter}`)));
      const privateKey = bytesToNumberBE(material) % ORDER;
      if (privateKey > 0n) {
        return { amount, privateKey, publicKey: pointHex(Point.BASE.multiply(privateKey)) };
      }
      counter += 1;
    }
    throw new Error("key derivation failed");
  });
}

export function keysetId(keys: MintKey[]): string {
  const packed = concatBytes(...keys.slice().sort((a, b) => a.amount - b.amount).map((key) => hexToBytes(key.publicKey)));
  return `00${bytesToHex(sha256(packed)).slice(0, 14)}`;
}

export function signBlinded(privateKey: bigint, blindedHex: string): string {
  return pointHex(parsePoint(blindedHex).multiply(privateKey));
}

export function verifyProof(privateKey: bigint, secret: string, signatureHex: string): boolean {
  try {
    const expected = hashToCurve(secret).multiply(privateKey);
    return expected.equals(parsePoint(signatureHex));
  } catch {
    return false;
  }
}

export function proofY(secret: string): string {
  return pointHex(hashToCurve(secret));
}
