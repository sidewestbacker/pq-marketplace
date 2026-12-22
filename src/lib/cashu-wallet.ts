import { secp256k1 } from "@noble/curves/secp256k1";
import { hashToCurve, parsePoint, pointHex } from "./mint-crypto";
import { encodeCashuToken, type CashuProof } from "./cashu-token";

const Point = secp256k1.ProjectivePoint;
const ORDER = secp256k1.CURVE.n;

function randomScalar(): bigint {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  const scalar = value % ORDER;
  return scalar === 0n ? 1n : scalar;
}

function splitAmount(amount: number): number[] {
  const parts: number[] = [];
  let rest = amount;
  for (let bit = 25; bit >= 0; bit -= 1) {
    const value = 2 ** bit;
    while (rest >= value) {
      parts.push(value);
      rest -= value;
    }
  }
  return parts;
}

export async function mintCashuToken(mintUrl: string, quoteId: string, amount: number): Promise<string> {
  const keysResponse = await fetch(`${mintUrl.replace(/\/$/, "")}/v1/keys`);
  const keysBody = (await keysResponse.json()) as { keysets?: Array<{ id: string; keys: Record<string, string> }> };
  const keyset = keysBody.keysets?.[0];
  if (!keyset) throw new Error("mint_keys_missing");
  const prepared = splitAmount(amount).map((part) => {
    const secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const r = randomScalar();
    const blinded = hashToCurve(secret).add(Point.BASE.multiply(r));
    return { amount: part, secret, r, B_: pointHex(blinded) };
  });
  const mintResponse = await fetch(`${mintUrl.replace(/\/$/, "")}/v1/mint/bolt11`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      quote: quoteId,
      outputs: prepared.map((item) => ({ amount: item.amount, id: keyset.id, B_: item.B_ })),
    }),
  });
  const minted = (await mintResponse.json()) as { signatures?: Array<{ amount: number; C_: string }>; detail?: string };
  if (!mintResponse.ok || !minted.signatures) throw new Error(minted.detail || "mint_failed");
  const proofs: CashuProof[] = minted.signatures.map((signature, index) => {
    const item = prepared[index];
    const key = keyset.keys[String(item.amount)];
    if (!key) throw new Error("mint_keys_missing");
    const unblinded = parsePoint(signature.C_).add(parsePoint(key).multiply(item.r).negate());
    return { amount: item.amount, id: keyset.id, secret: item.secret, C: pointHex(unblinded) };
  });
  return encodeCashuToken(mintUrl.replace(/\/$/, ""), proofs);
}
