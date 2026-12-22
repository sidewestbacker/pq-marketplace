export const ARBITRUM_CHAIN_ID = "0xa4b1";
export const ETHEREUM_CHAIN_ID = "0x1";
export const ARBITRUM_USDC_CONTRACT = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
export const ETHEREUM_USDC_CONTRACT = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

type EvmProvider = {
  isBackpack?: boolean;
  providers?: EvmProvider[];
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

type Eip6963Detail = {
  info?: { uuid?: string; name?: string; rdns?: string };
  provider?: EvmProvider;
};

type WindowWithEvm = Window & {
  backpack?: { ethereum?: EvmProvider };
  ethereum?: EvmProvider;
};

function discoverEip6963(): Eip6963Detail[] {
  if (typeof window === "undefined") return [];
  const providers: Eip6963Detail[] = [];
  const onAnnounce = (event: Event) => {
    const detail = (event as CustomEvent<Eip6963Detail>).detail;
    if (detail?.provider) providers.push(detail);
  };
  window.addEventListener("eip6963:announceProvider", onAnnounce);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  window.removeEventListener("eip6963:announceProvider", onAnnounce);
  return providers;
}

export function resolveEvmProvider(preferBackpack = true): { provider: EvmProvider; name: string } | null {
  if (typeof window === "undefined") return null;
  const host = window as WindowWithEvm;
  if (preferBackpack && host.backpack?.ethereum) {
    return { provider: host.backpack.ethereum, name: "Backpack EVM" };
  }
  const announced = discoverEip6963();
  const backpackAnnounced = announced.find(
    (item) => /backpack/i.test(item.info?.name ?? "") || item.info?.rdns === "app.backpack",
  );
  if (preferBackpack && backpackAnnounced?.provider) {
    return { provider: backpackAnnounced.provider, name: backpackAnnounced.info?.name || "Backpack EVM" };
  }
  if (host.ethereum?.providers?.length) {
    const bp = host.ethereum.providers.find((p) => p.isBackpack);
    if (bp) return { provider: bp, name: "Backpack EVM" };
  }
  if (host.ethereum) {
    return { provider: host.ethereum, name: host.ethereum.isBackpack ? "Backpack EVM" : "EVM Wallet" };
  }
  if (announced[0]?.provider) {
    return { provider: announced[0].provider, name: announced[0].info?.name || "EVM Wallet" };
  }
  return null;
}

export function evmWalletAvailable(): boolean {
  return Boolean(resolveEvmProvider(true));
}

export function chainLabel(chainId: string | null | undefined): string {
  const id = (chainId ?? "").toLowerCase();
  if (id === ARBITRUM_CHAIN_ID || id === "42161") return "Arbitrum One";
  if (id === ETHEREUM_CHAIN_ID || id === "1") return "Ethereum";
  if (id === "0xa") return "Optimism";
  if (id === "0x2105") return "Base";
  if (id === "0x89") return "Polygon";
  return id ? `Chain ${id}` : "EVM";
}

export async function connectEvmWallet(
  preferBackpack = true,
): Promise<{ address: string; chainId: string; walletName: string }> {
  const resolved = resolveEvmProvider(preferBackpack);
  if (!resolved) throw new Error("wallet_missing");
  const accounts = (await resolved.provider.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts?.[0] ?? "";
  if (!address) throw new Error("wallet_missing");
  const chainId = String((await resolved.provider.request({ method: "eth_chainId" })) ?? "0x1").toLowerCase();
  return { address, chainId, walletName: resolved.name };
}

export async function switchToArbitrum(): Promise<string> {
  const resolved = resolveEvmProvider(true);
  if (!resolved) throw new Error("wallet_missing");
  try {
    await resolved.provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: ARBITRUM_CHAIN_ID }],
    });
    return ARBITRUM_CHAIN_ID;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await resolved.provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: ARBITRUM_CHAIN_ID,
            chainName: "Arbitrum One",
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://arb1.arbitrum.io/rpc"],
            blockExplorerUrls: ["https://arbiscan.io"],
          },
        ],
      });
      return ARBITRUM_CHAIN_ID;
    }
    throw err;
  }
}

function pad32(hexWithoutPrefix: string): string {
  return hexWithoutPrefix.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

function hexToFloat(hex: string, decimals: number): string {
  try {
    const value = BigInt(hex || "0x0");
    const divisor = BigInt(10) ** BigInt(decimals);
    const whole = value / divisor;
    const frac = (value % divisor).toString().padStart(decimals, "0").slice(0, decimals >= 18 ? 5 : 2);
    return `${whole.toString()}.${frac}`;
  } catch {
    return "0.00";
  }
}

export async function fetchEvmBalances(
  address: string,
  chainId: string,
): Promise<{ eth: string; usdc: string; chainName: string }> {
  const resolved = resolveEvmProvider(true);
  if (!resolved) return { eth: "0.00000", usdc: "0.00", chainName: chainLabel(chainId) };
  const ethHex = String(
    (await resolved.provider.request({ method: "eth_getBalance", params: [address, "latest"] }).catch(() => "0x0")) ??
      "0x0",
  );
  const usdcContract =
    chainId.toLowerCase() === ARBITRUM_CHAIN_ID
      ? ARBITRUM_USDC_CONTRACT
      : chainId.toLowerCase() === ETHEREUM_CHAIN_ID
        ? ETHEREUM_USDC_CONTRACT
        : null;
  let usdc = "0.00";
  if (usdcContract) {
    const data = `0x70a08231${pad32(address)}`;
    const usdcHex = String(
      (await resolved.provider
        .request({ method: "eth_call", params: [{ to: usdcContract, data }, "latest"] })
        .catch(() => "0x0")) ?? "0x0",
    );
    usdc = hexToFloat(usdcHex, 6);
  }
  return {
    eth: hexToFloat(ethHex, 18),
    usdc,
    chainName: chainLabel(chainId),
  };
}

export async function sendArbitrumUsdc(fromAddress: string, toAddress: string, amountUsd: number): Promise<string> {
  const resolved = resolveEvmProvider(true);
  if (!resolved) throw new Error("wallet_missing");
  if (!/^0x[a-fA-F0-9]{40}$/.test(toAddress.trim())) throw new Error("invalid_evm_address");
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) throw new Error("invalid_amount");
  const currentChain = String((await resolved.provider.request({ method: "eth_chainId" })) ?? "").toLowerCase();
  if (currentChain !== ARBITRUM_CHAIN_ID) {
    await switchToArbitrum();
  }
  const units = BigInt(Math.round(amountUsd * 1_000_000));
  const data = `0xa9059cbb${pad32(toAddress.trim())}${units.toString(16).padStart(64, "0")}`;
  const txHash = (await resolved.provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: fromAddress,
        to: ARBITRUM_USDC_CONTRACT,
        data,
        value: "0x0",
      },
    ],
  })) as string;
  return txHash;
}
