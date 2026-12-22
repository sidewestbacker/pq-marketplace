import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import bs58 from "bs58";

type SolanaProvider = {
  isPhantom?: boolean;
  publicKey?: { toBase58?: () => string; toString?: () => string };
  connect: () => Promise<{ publicKey?: { toBase58?: () => string; toString?: () => string } }>;
  signAndSendTransaction?: (transaction: Transaction) => Promise<{ signature: string } | string>;
  signTransaction?: (transaction: Transaction) => Promise<Transaction>;
};

type StandardWallet = {
  name?: string;
  features?: {
    "standard:connect"?: { connect: () => Promise<{ accounts?: Array<{ address?: string }> }> };
    "solana:signAndSendTransaction"?: {
      signAndSendTransaction: (input: { account: { address?: string }; transaction: Uint8Array; chain: string }) => Promise<Array<{ signature: Uint8Array }>>;
    };
  };
};

function injectedProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    solana?: SolanaProvider;
    solflare?: SolanaProvider;
    backpack?: SolanaProvider;
    phantom?: { solana?: SolanaProvider };
  };
  return host.phantom?.solana ?? host.solflare ?? host.backpack ?? host.solana ?? null;
}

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

function provider(): SolanaProvider | null {
  const injected = injectedProvider();
  if (injected) return injected;
  const standard = standardWallets().find((wallet) => wallet.features?.["standard:connect"] && wallet.features["solana:signAndSendTransaction"]);
  if (!standard?.features?.["standard:connect"] || !standard.features["solana:signAndSendTransaction"]) return null;
  const connectFeature = standard.features["standard:connect"];
  const sendFeature = standard.features["solana:signAndSendTransaction"];
  let address = "";
  return {
    connect: async () => {
      const result = await connectFeature.connect();
      address = result.accounts?.[0]?.address ?? "";
      return { publicKey: { toBase58: () => address, toString: () => address } };
    },
    signAndSendTransaction: async (transaction) => {
      const sent = await sendFeature.signAndSendTransaction({
        account: { address },
        transaction: await transaction.serialize({ requireAllSignatures: false, verifySignatures: false }),
        chain: "solana:mainnet",
      });
      const signature = sent[0]?.signature;
      if (!signature) throw new Error("wallet_missing");
      return { signature: bs58.encode(signature) };
    },
  };
}

export function solanaWalletAvailable(): boolean {
  return Boolean(provider());
}

export async function sendSolanaPayment(
  recipient: string,
  amountSol: string,
  memo: string,
  reference: string,
  fee?: { address: string; amountSol: string },
): Promise<string> {
  const wallet = provider();
  if (!wallet) throw new Error("wallet_missing");
  const connected = await wallet.connect();
  const payerText = connected.publicKey?.toBase58?.() ?? connected.publicKey?.toString?.() ?? wallet.publicKey?.toBase58?.() ?? "";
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
    transaction.add(SystemProgram.transfer({
      fromPubkey: new PublicKey(payerText),
      toPubkey: new PublicKey(fee.address),
      lamports: feeLamports,
    }));
  }
  transaction.feePayer = new PublicKey(payerText);
  transaction.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  if (memo) {
    transaction.add(new TransactionInstruction({
      keys: [],
      programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      data: new TextEncoder().encode(memo),
    }));
  }
  if (wallet.signAndSendTransaction) {
    const sent = await wallet.signAndSendTransaction(transaction);
    return typeof sent === "string" ? sent : sent.signature;
  }
  if (!wallet.signTransaction) throw new Error("wallet_missing");
  const signed = await wallet.signTransaction(transaction);
  return connection.sendRawTransaction(await signed.serialize());
}
