function encodeLength(major: number, length: number): Buffer {
  if (length < 24) return Buffer.from([(major << 5) | length]);
  if (length < 256) return Buffer.from([(major << 5) | 24, length]);
  if (length < 65536) {
    const buf = Buffer.alloc(3);
    buf[0] = (major << 5) | 25;
    buf.writeUInt16BE(length, 1);
    return buf;
  }
  const buf = Buffer.alloc(5);
  buf[0] = (major << 5) | 26;
  buf.writeUInt32BE(length, 1);
  return buf;
}

function encodeCbor(value: unknown): Buffer {
  if (value === null) return Buffer.from([0xf6]);
  if (value === false) return Buffer.from([0xf4]);
  if (value === true) return Buffer.from([0xf5]);
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return encodeLength(0, value);
  }
  if (typeof value === "string") {
    const bytes = Buffer.from(value, "utf8");
    return Buffer.concat([encodeLength(3, bytes.length), bytes]);
  }
  if (Array.isArray(value)) {
    return Buffer.concat([encodeLength(4, value.length), ...value.map((item) => encodeCbor(item))]);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return Buffer.concat([
      encodeLength(5, entries.length),
      ...entries.flatMap(([key, item]) => [encodeCbor(key), encodeCbor(item)]),
    ]);
  }
  throw new Error("unsupported cbor value");
}

export function encodeCashuPaymentRequest(input: {
  id: string;
  amountSats: number;
  mint?: string | null;
  description: string;
}): string {
  const payload: Record<string, unknown> = {
    i: input.id.slice(0, 64),
    a: input.amountSats,
    u: "sat",
    d: input.description.slice(0, 140),
    s: true,
  };
  if (input.mint) payload.m = [input.mint];
  const encoded = encodeCbor(payload).toString("base64url");
  return `creqA${encoded}`;
}
