import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import bs58 from "bs58";

export type SolanaWalletId = "backpack" | "phantom" | "solflare" | "standard" | "auto";

type SolanaProvider = {
  isBackpack?: boolean;
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toBase58?: () => string; toString?: () => string };
  connect: () => Promise<{ publicKey?: { toBase58?: () => string; toString?: () => string } }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (transaction: Transaction) => Promise<{ signature: string } | string>;
  signTransaction?: (transaction: Transaction) => Promise<Transaction>;
};

type StandardWallet = {
  name?: string;
  features?: {
    "standard:connect"?: { connect: () => Promise<{ accounts?: Array<{ address?: string }> }> };
    "standard:disconnect"?: { disconnect: () => Promise<void> };
    "solana:signAndSendTransaction"?: {
      signAndSendTransaction: (input: {
        account: { address?: string };
        transaction: Uint8Array;
        chain: string;
      }) => Promise<Array<{ signature: Uint8Array }>>;
    };
  };
};

type WindowWithSolana = Window & {
  solana?: SolanaProvider;
  solflare?: SolanaProvider;
  backpack?: SolanaProvider & { solana?: SolanaProvider };
  phantom?: { solana?: SolanaProvider };
};

function standardWallets(): StandardWallet[] {
  if (typeof window === "undefined") return [];
  const found: StandardWallet[] = [];
  type WalletApi = { register: (...wallets: StandardWallet[]) => () => void };
  const walletApi: WalletApi = {
    register: (...wallets: StandardWallet[]) => {
      found.push(...wallets);
      return () => undefined;
    },
  };
  const onRegister = (event: Event) => {
    const detail = (event as CustomEvent<(walletApi: WalletApi) => void>).detail;
    if (typeof detail === "function") detail(walletApi);
  };
  window.addEventListener("wallet-standard:register-wallet", onRegister);
  window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: walletApi }));
  window.removeEventListener("wallet-standard:register-wallet", onRegister);
  return found;
}

function wrapStandardWallet(standard: StandardWallet): SolanaProvider | null {
  const connectFeature = standard.features?.["standard:connect"];
  const sendFeature = standard.features?.["solana:signAndSendTransaction"];
  const disconnectFeature = standard.features?.["standard:disconnect"];
  if (!connectFeature) return null;
  let address = "";
  return {
    connect: async () => {
      const result = await connectFeature.connect();
      address = result.accounts?.[0]?.address ?? "";
      return { publicKey: { toBase58: () => address, toString: () => address } };
    },
    disconnect: disconnectFeature ? () => disconnectFeature.disconnect() : undefined,
    signAndSendTransaction: sendFeature
      ? async (transaction) => {
          const sent = await sendFeature.signAndSendTransaction({
            account: { address },
            transaction: await transaction.serialize({ requireAllSignatures: false, verifySignatures: false }),
            chain: "solana:mainnet",
          });
          const signature = sent[0]?.signature;
          if (!signature) throw new Error("wallet_missing");
          return { signature: bs58.encode(signature) };
        }
      : undefined,
  };
}

function backpackSolanaProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  const host = window as WindowWithSolana;
  if (host.backpack?.solana && typeof host.backpack.solana.connect === "function") return host.backpack.solana;
  if (host.backpack && typeof host.backpack.connect === "function") return host.backpack;
  if (host.solana?.isBackpack) return host.solana;
  const standard = standardWallets().find((w) => /backpack/i.test(w.name ?? ""));
  return standard ? wrapStandardWallet(standard) : null;
}

function phantomProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  const host = window as WindowWithSolana;
  if (host.phantom?.solana) return host.phantom.solana;
  if (host.solana?.isPhantom) return host.solana;
  const standard = standardWallets().find((w) => /phantom/i.test(w.name ?? ""));
  return standard ? wrapStandardWallet(standard) : null;
}

function solflareProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  const host = window as WindowWithSolana;
  if (host.solflare) return host.solflare;
  if (host.solana?.isSolflare) return host.solana;
  const standard = standardWallets().find((w) => /solflare/i.test(w.name ?? ""));
  return standard ? wrapStandardWallet(standard) : null;
}

function resolveProvider(preferred: SolanaWalletId = "auto"): { wallet: SolanaProvider; name: string } | null {
  if (typeof window === "undefined") return null;
  if (preferred === "backpack") {
    const bp = backpackSolanaProvider();
    return bp ? { wallet: bp, name: "Backpack" } : null;
  }
  if (preferred === "phantom") {
    const ph = phantomProvider();
    return ph ? { wallet: ph, name: "Phantom" } : null;
  }
  if (preferred === "solflare") {
    const sf = solflareProvider();
    return sf ? { wallet: sf, name: "Solflare" } : null;
  }
  const bp = backpackSolanaProvider();
  if (bp) return { wallet: bp, name: "Backpack" };
  const ph = phantomProvider();
  if (ph) return { wallet: ph, name: "Phantom" };
  const sf = solflareProvider();
  if (sf) return { wallet: sf, name: "Solflare" };
  const host = window as WindowWithSolana;
  if (host.solana) return { wallet: host.solana, name: "Solana Wallet" };
  const standard = standardWallets().find((w) => w.features?.["standard:connect"]);
  if (standard) {
    const wrapped = wrapStandardWallet(standard);
    if (wrapped) return { wallet: wrapped, name: standard.name || "Wallet Standard" };
  }
  return null;
}

export function detectSolanaWallets(): Array<{ id: "backpack" | "phantom" | "solflare"; name: string; available: boolean }> {
  return [
    { id: "backpack", name: "Backpack", available: Boolean(backpackSolanaProvider()) },
    { id: "phantom", name: "Phantom", available: Boolean(phantomProvider()) },
    { id: "solflare", name: "Solflare", available: Boolean(solflareProvider()) },
  ];
}

export function solanaWalletAvailable(): boolean {
  return Boolean(resolveProvider("auto"));
}

export async function connectSolanaWallet(
  preferred: SolanaWalletId = "auto",
): Promise<{ address: string; walletName: string }> {
  const resolved = resolveProvider(preferred);
  if (!resolved) throw new Error("wallet_missing");
  const connected = await resolved.wallet.connect();
  const address =
    connected?.publicKey?.toBase58?.() ??
    connected?.publicKey?.toString?.() ??
    resolved.wallet.publicKey?.toBase58?.() ??
    resolved.wallet.publicKey?.toString?.() ??
    "";
  if (!address) throw new Error("wallet_missing");
  return { address, walletName: resolved.name };
}

export async function disconnectSolanaWallet(preferred: SolanaWalletId = "auto"): Promise<void> {
  const resolved = resolveProvider(preferred);
  await resolved?.wallet.disconnect?.().catch(() => undefined);
}

export function isValidSolanaAddress(value: string): boolean {
  try {
    new PublicKey(value.trim());
    return true;
  } catch {
    return false;
  }
}

export function backpackDeepLink(targetUrl?: string): string {
  const url = targetUrl || (typeof window !== "undefined" ? window.location.href : "https://pq-marketplace.netlify.app");
  return `https://backpack.app/ul/browse/${encodeURIComponent(url)}`;
}

export async function sendSolanaPayment(
  recipient: string,
  amountSol: string,
  memo: string,
  reference: string,
  fee?: { address: string; amountSol: string },
  preferred: SolanaWalletId = "auto",
): Promise<string> {
  const resolved = resolveProvider(preferred) ?? resolveProvider("auto");
  const wallet = resolved?.wallet;
  if (!wallet) throw new Error("wallet_missing");
  const connected = await wallet.connect();
  const payerText =
    connected.publicKey?.toBase58?.() ??
    connected.publicKey?.toString?.() ??
    wallet.publicKey?.toBase58?.() ??
    "";
  if (!payerText) throw new Error("wallet_missing");
  if (!reference || !memo) throw new Error("payment_unverified");
  const lamports = Math.round(Number(amountSol) * 1_000_000_000);
  if (!Number.isFinite(lamports) || lamports <= 0) throw new Error("invalid_amount");
  const connection = new Connection("https://api.mainnet-beta.solana.com", "confirmed");
  const transfer = SystemProgram.transfer({
    fromPubkey: new PublicKey(payerText),
    toPubkey: new PublicKey(recipient),
    lamports,
  });
  transfer.keys.push({ pubkey: new PublicKey(reference), isSigner: false, isWritable: false });
  const transaction = new Transaction().add(transfer);
  if (fee?.address && fee.amountSol) {
    const feeLamports = Math.round(Number(fee.amountSol) * 1_000_000_000);
    if (!Number.isFinite(feeLamports) || feeLamports <= 0) throw new Error("invalid_amount");
    transaction.add(
      SystemProgram.transfer({
        fromPubkey: new PublicKey(payerText),
        toPubkey: new PublicKey(fee.address),
        lamports: feeLamports,
      }),
    );
  }
  transaction.feePayer = new PublicKey(payerText);
  transaction.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  if (memo) {
    transaction.add(
      new TransactionInstruction({
        keys: [],
        programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
        data: new TextEncoder().encode(memo),
      }),
    );
  }
  if (wallet.signAndSendTransaction) {
    const sent = await wallet.signAndSendTransaction(transaction);
    return typeof sent === "string" ? sent : sent.signature;
  }
  if (!wallet.signTransaction) throw new Error("wallet_missing");
  const signed = await wallet.signTransaction(transaction);
  return connection.sendRawTransaction(await signed.serialize());
}
