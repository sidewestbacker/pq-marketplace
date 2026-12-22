import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";

const FLAGS: Record<Lang, { title: string; svg: ReactNode }> = {
  de: {
    title: "Deutsch",
    svg: (
      <>
        <rect width="18" height="4" y="0" fill="#000" />
        <rect width="18" height="4" y="4" fill="#dd0000" />
        <rect width="18" height="4" y="8" fill="#ffce00" />
      </>
    ),
  },
  pl: {
    title: "Polski",
    svg: (
      <>
        <rect width="18" height="6" y="0" fill="#fff" />
        <rect width="18" height="6" y="6" fill="#dc143c" />
      </>
    ),
  },
  en: {
    title: "English",
    svg: (
      <>
        <rect width="18" height="12" fill="#012169" />
        <path d="M0 0 L18 12 M18 0 L0 12" stroke="#fff" strokeWidth="2.4" />
        <path d="M0 0 L18 12 M18 0 L0 12" stroke="#c8102e" strokeWidth="1.2" />
        <path d="M9 0 V12 M0 6 H18" stroke="#fff" strokeWidth="4" />
        <path d="M9 0 V12 M0 6 H18" stroke="#c8102e" strokeWidth="2.2" />
      </>
    ),
  },
  ru: {
    title: "Русский",
    svg: (
      <>
        <rect width="18" height="4" y="0" fill="#fff" />
        <rect width="18" height="4" y="4" fill="#0039a6" />
        <rect width="18" height="4" y="8" fill="#d52b1e" />
      </>
    ),
  },
  uk: {
    title: "Українська",
    svg: (
      <>
        <rect width="18" height="6" y="0" fill="#0057b7" />
        <rect width="18" height="6" y="6" fill="#ffd700" />
      </>
    ),
  },
};

export function LangFlag({ lang }: { lang: Lang }) {
  const flag = FLAGS[lang];
  return (
    <svg className="lang-flag" viewBox="0 0 18 12" width="18" height="12" role="img" aria-label={flag.title}>
      {flag.svg}
    </svg>
  );
}
