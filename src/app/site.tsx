/** What the game's page is made of, shared by every language's address. */
import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import { InlineScript } from "@/components/InlineScript";
import { LocalizedGame } from "@/components/LocalizedGame";
import { translate } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { langPath } from "@/i18n/paths";
import { LANGS, type Lang } from "@/i18n/text";
import "./globals.css";

const sans = B612({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = B612_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-mono", display: "swap" });

/** The site's public address, for absolute links in share cards. Unset, Next.js falls back to the deployment's own. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** Share cards name a language with its region. */
const OG_LOCALE: Record<Lang, string> = {
  en: "en_US",
  ko: "ko_KR",
  ja: "ja_JP",
  "zh-Hans": "zh_CN",
  "zh-Hant": "zh_TW",
  es: "es_ES",
};

const KEYWORDS: Partial<Record<Lang, string[]>> = {
  en: ["airport game", "air traffic control", "ATC simulator", "tower control", "browser game"],
  ko: ["공항 게임", "관제 게임", "관제 시뮬레이터", "항공 관제", "브라우저 게임"],
  ja: ["空港ゲーム", "航空管制", "管制シミュレーター", "ブラウザゲーム"],
  "zh-Hans": ["机场游戏", "空中交通管制", "管制模拟器", "网页游戏"],
  "zh-Hant": ["機場遊戲", "航空管制", "管制模擬器", "網頁遊戲"],
  es: ["juego de aeropuerto", "control de tráfico aéreo", "simulador ATC", "juego de navegador"],
};

/** Every language's address, for search engines to offer the right one; English for anyone else. */
const ALTERNATES: Record<string, string> = {
  ...Object.fromEntries(LANGS.map((l) => [l, langPath(l)])),
  "x-default": "/",
};

/**
 * The share picture (opengraph-image.jpg, twitter-image.jpg beside this file). With a layout
 * per language there is no single one for Next.js to attach them to, so they are named here.
 */
const SHARE_IMAGE = {
  width: 1200,
  height: 630,
  alt: "AIRPORT 24H: an airliner pushing back from the terminal, seen from above",
};

export const viewport: Viewport = {
  themeColor: "#14202c",
  viewportFit: "cover",
};

export async function siteMetadata(lang: Lang): Promise<Metadata> {
  await loadLocale(lang);
  const title = translate(lang, "ui.meta.title");
  const description = translate(lang, "ui.meta.description");
  return {
    metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
    title,
    description,
    applicationName: "AIRPORT 24H",
    keywords: KEYWORDS[lang],
    alternates: { canonical: langPath(lang), languages: ALTERNATES },
    openGraph: {
      type: "website",
      url: langPath(lang),
      siteName: "AIRPORT 24H",
      title,
      description,
      locale: OG_LOCALE[lang],
      alternateLocale: LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]),
      images: [{ url: "/opengraph-image.jpg", ...SHARE_IMAGE }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: "/twitter-image.jpg", ...SHARE_IMAGE }],
    },
  };
}

/**
 * Runs before the first paint. Applies the saved colour theme, so a reload does not flash
 * the default one (key and names as in src/client/theme.ts). And at the root address, which
 * is English, someone who picked another language here before goes on to that one's address
 * (key as in src/client/lang.ts); an address that names its language is left as it is.
 */
const BEFORE_PAINT =
  '(function(){try{var d=document.documentElement,s=localStorage;' +
  'var t=s.getItem("airport24h.theme");if(t==="paper"||t==="board")d.setAttribute("data-theme",t);' +
  'var l=s.getItem("airport24h.lang");' +
  `if(location.pathname==="/"&&${JSON.stringify(LANGS.filter((l) => l !== "en"))}.indexOf(l)>=0)` +
  '{d.style.visibility="hidden";location.replace("/"+l.toLowerCase()+location.search+location.hash)}' +
  "}catch(e){}})()";

export function Document({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={BEFORE_PAINT} />
      </head>
      <body>{children}</body>
    </html>
  );
}

/** The game, with a description of it for search engines. */
export async function GamePage({ lang }: { lang: Lang }) {
  await loadLocale(lang);
  const game = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: "AIRPORT 24H",
    description: translate(lang, "ui.meta.description"),
    ...(SITE_URL
      ? { url: new URL(langPath(lang), SITE_URL).href, image: new URL("/opengraph-image.jpg", SITE_URL).href }
      : {}),
    genre: ["Simulation", "Strategy"],
    gamePlatform: "Web browser",
    applicationCategory: "Game",
    operatingSystem: "Any",
    playMode: "SinglePlayer",
    inLanguage: LANGS,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(game).replace(/</g, "\\u003c") }}
      />
      <LocalizedGame lang={lang} />
    </>
  );
}
