import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type WalletEncryptionMode = "env" | "local-dev";

export function walletEncryptionMode(): WalletEncryptionMode {
  return (process.env.WALLET_ENCRYPTION_KEY?.trim() ?? "") !== "" ? "env" : "local-dev";
}

function keyFromEnv(raw: string): Buffer {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  const decoded = Buffer.from(raw, "base64");
  if (decoded.length === 32) return decoded;
  return createHash("sha256").update(raw).digest();
}

const localKeys = globalThis as unknown as { pqLocalWalletKey?: Buffer };

async function encryptionKey(): Promise<Buffer> {
  const raw = process.env.WALLET_ENCRYPTION_KEY?.trim() ?? "";
  if (raw) return keyFromEnv(raw);
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  if (published) throw new Error("WALLET_ENCRYPTION_KEY is not set");
  if (localKeys.pqLocalWalletKey) return localKeys.pqLocalWalletKey;
  const file = path.join(process.cwd(), ".pglite", "local-dev.key");
  try {
    const saved = (await readFile(file, "utf8")).trim();
    if (/^[0-9a-f]{64}$/i.test(saved)) {
      localKeys.pqLocalWalletKey = Buffer.from(saved, "hex");
      return localKeys.pqLocalWalletKey;
    }
  } catch {
    // First local start creates the development key below.
  }
  const created = randomBytes(32);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, created.toString("hex"), { mode: 0o600 });
  localKeys.pqLocalWalletKey = created;
  return created;
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export async function decryptSecret(payload: string): Promise<string> {
  const [version, iv, tag, ciphertext] = payload.split(":");
  if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("invalid_ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", await encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}
