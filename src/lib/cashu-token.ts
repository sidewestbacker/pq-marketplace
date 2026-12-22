export type CashuProof = {
  amount: number;
  id: string;
  secret: string;
  C: string;
};

function decodeBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function readCbor(buffer: Uint8Array, offset = 0): { value: unknown; offset: number } {
  const first = buffer[offset];
  const major = first >> 5;
  const extra = first & 31;
  let cursor = offset + 1;
  let length = extra;
  if (extra === 24) {
    length = buffer[cursor];
    cursor += 1;
  } else if (extra === 25) {
    length = (buffer[cursor] << 8) | buffer[cursor + 1];
    cursor += 2;
  } else if (extra === 26) {
    length = ((buffer[cursor] << 24) | (buffer[cursor + 1] << 16) | (buffer[cursor + 2] << 8) | buffer[cursor + 3]) >>> 0;
    cursor += 4;
  }
  if (major === 0) return { value: length, offset: cursor };
  if (major === 2 || major === 3) {
    const slice = buffer.subarray(cursor, cursor + length);
    cursor += length;
    return { value: major === 3 ? new TextDecoder().decode(slice) : slice, offset: cursor };
  }
  if (major === 4) {
    const items: unknown[] = [];
    for (let i = 0; i < length; i += 1) {
      const next = readCbor(buffer, cursor);
      items.push(next.value);
      cursor = next.offset;
    }
    return { value: items, offset: cursor };
  }
  if (major === 5) {
    const record: Record<string, unknown> = {};
    for (let i = 0; i < length; i += 1) {
      const key = readCbor(buffer, cursor);
      const item = readCbor(buffer, key.offset);
      record[String(key.value)] = item.value;
      cursor = item.offset;
    }
    return { value: record, offset: cursor };
  }
  throw new Error("unsupported_cbor");
}

function proofsFromUnknown(value: unknown): CashuProof[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const proof = item as Record<string, unknown>;
    const amount = Number(proof.amount ?? proof.a);
    const id = String(proof.id ?? proof.i ?? "");
    const secret = String(proof.secret ?? proof.s ?? "");
    const signature = String(proof.C ?? proof.c ?? "");
    if (!Number.isInteger(amount) || amount < 1 || !secret || !signature) return [];
    return [{ amount, id, secret, C: signature }];
  });
}

export function decodeCashuToken(token: string): { mint: string | null; proofs: CashuProof[] } {
  try {
    return decodeCashuTokenInner(token);
  } catch {
    throw new Error("invalid_cashu_token");
  }
}

function decodeCashuTokenInner(token: string): { mint: string | null; proofs: CashuProof[] } {
  const raw = token.trim();
  if (raw.startsWith("cashuA")) {
    const parsed = JSON.parse(new TextDecoder().decode(decodeBase64Url(raw.slice(6)))) as Record<string, unknown>;
    const groups = Array.isArray(parsed.token) ? parsed.token : [parsed];
    const proofs = groups.flatMap((group) => proofsFromUnknown((group as Record<string, unknown>).proofs));
    const mint = typeof (groups[0] as Record<string, unknown> | undefined)?.mint === "string"
      ? String((groups[0] as Record<string, unknown>).mint)
      : null;
    return { mint, proofs };
  }
  if (raw.startsWith("cashuB")) {
    const parsed = readCbor(decodeBase64Url(raw.slice(6))).value as Record<string, unknown>;
    const groups = Array.isArray(parsed.t) ? parsed.t : [];
    const proofs = groups.flatMap((group) => {
      const record = group as Record<string, unknown>;
      return proofsFromUnknown(record.p);
    });
    const mint = typeof (groups[0] as Record<string, unknown> | undefined)?.m === "string"
      ? String((groups[0] as Record<string, unknown>).m)
      : null;
    return { mint, proofs };
  }
  throw new Error("invalid_cashu_token");
}

export function encodeCashuToken(mint: string, proofs: CashuProof[]): string {
  const payload = { token: [{ mint, proofs }], unit: "sat", memo: "" };
  return `cashuA${encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)))}`;
}
