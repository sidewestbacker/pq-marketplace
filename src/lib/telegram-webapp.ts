"use client";

type TelegramWebAppApi = {
  initData?: string;
  initDataUnsafe?: { user?: { language_code?: string }; start_param?: string };
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
};

export function getTelegramWebApp(): TelegramWebAppApi | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { Telegram?: { WebApp?: TelegramWebAppApi } }).Telegram?.WebApp ?? null;
}

export function isTelegramMiniApp(): boolean {
  const wa = getTelegramWebApp();
  return Boolean(wa && (wa.initData || wa.initDataUnsafe?.user));
}

export function openExternalUrl(url: string): void {
  if (typeof window === "undefined" || !url) return;
  const trimmed = url.trim();
  const wa = getTelegramWebApp();

  if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(trimmed)) {
    if (wa?.openTelegramLink) {
      wa.openTelegramLink(trimmed);
      return;
    }
    window.open(trimmed, "_blank", "noopener,noreferrer");
    return;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    if (wa?.openLink && isTelegramMiniApp()) {
      wa.openLink(trimmed, { try_instant_view: false });
      return;
    }
    window.open(trimmed, "_blank", "noopener,noreferrer");
    return;
  }

  // Custom schemes: cakewallet://, monero:, bitcoin:, solana:, lightning:, cashu:
  const link = document.createElement("a");
  link.href = trimmed;
  link.rel = "noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === "undefined" || !text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback for Telegram iOS/Android WebView where navigator.clipboard may be restricted
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
