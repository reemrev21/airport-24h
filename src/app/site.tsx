/** What the game's page is made of, shared by every language's address. */
import { OfflineCopy } from "@/components/OfflineCopy";
import { Stats } from "@/components/Stats";
import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import { InlineScript } from "@/components/InlineScript";
import { LocalizedGame } from "@/components/LocalizedGame";
import { loadLocale } from "@/i18n/locales";
import { BEFORE_PAINT } from "@/i18n/beforePaint";
import { metaDescription, metaTitle } from "@/i18n/meta";
import { translate } from "@/i18n/format";
import { BUNDLED } from "@/client/bundle";
import { gamePath, manifestPath, type Place } from "@/i18n/paths";
import { dirOf, LANGS, type Lang } from "@/i18n/text";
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
  ko: ["공항 게임", "관제 게임", "관제 시뮬레이터", "항공 관제", "브라우저 게임", "에어포트 24H"],
  ja: ["空港ゲーム", "航空管制", "管制シミュレーター", "ブラウザゲーム"],
  "zh-Hans": ["机场游戏", "空中交通管制", "管制模拟器", "网页游戏"],
  "zh-Hant": ["機場遊戲", "航空管制", "管制模擬器", "網頁遊戲"],
  es: ["juego de aeropuerto", "control de tráfico aéreo", "simulador ATC", "juego de navegador"],
};

/** The same page in every language, for search engines to offer the right one; English for anyone else. */
function alternates(mode: Place["mode"], scenario: Place["scenario"]): Record<string, string> {
  return {
    ...Object.fromEntries(LANGS.map((l) => [l, gamePath(l, mode, scenario)])),
    "x-default": gamePath("en", mode, scenario),
  };
}

/**
 * The share picture (opengraph-image.jpg, twitter-image.jpg beside this file). With a layout
 * per language there is no single one for Next.js to attach them to, so they are named here.
 */
const SHARE_IMAGE = { width: 1200, height: 630 };

/**
 * A scenario's page shows its own weather and name instead (public/og, drawn by scripts/og.mjs),
 * so a link to one scenario does not look like a link to the game.
 */
function scenarioShareImage(lang: Lang, scenario: NonNullable<Place["scenario"]>) {
  return {
    url: `/og/${lang.toLowerCase()}/${scenario}.jpg`,
    ...SHARE_IMAGE,
    alt: `AIRPORT 24H: ${translate(lang, `mode.scenario.${scenario}.title`)}`,
  };
}

/** Proves to Google Search Console that this site is ours. Public by design: it is a tag on the page. */
const GOOGLE_SITE_VERIFICATION = "QG2_2qR8HtYlBhJCsBf2IIJAFAt4eErFRkbgeALloRc";

export const viewport: Viewport = {
  themeColor: "#15161a",
  viewportFit: "cover",
};

export async function siteMetadata({ lang, mode, scenario = null }: Place): Promise<Metadata> {
  await loadLocale(lang);
  const title = metaTitle(lang, mode, scenario);
  const description = metaDescription(lang, mode, scenario);
  // Uploaded to a portal, the page is the portal's to describe and link: it names itself and no more.
  if (BUNDLED) return { title, description, applicationName: "AIRPORT 24H" };
  const path = gamePath(lang, mode, scenario);
  const shareImage = { ...SHARE_IMAGE, alt: translate(lang, "ui.meta.shareAlt") };
  const scenarioImage = mode === "scenario" && scenario ? scenarioShareImage(lang, scenario) : null;
  return {
    metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
    title,
    description,
    applicationName: "AIRPORT 24H",
    manifest: manifestPath(lang),
    keywords: KEYWORDS[lang],
    verification: { google: GOOGLE_SITE_VERIFICATION },
    alternates: { canonical: path, languages: alternates(mode, scenario) },
    openGraph: {
      type: "website",
      url: path,
      siteName: "AIRPORT 24H",
      title,
      description,
      locale: OG_LOCALE[lang],
      alternateLocale: LANGS.filter((l) => l !== lang).map((l) => OG_LOCALE[l]),
      images: [scenarioImage ?? { url: "/opengraph-image.jpg", ...shareImage }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [scenarioImage ?? { url: "/twitter-image.jpg", ...shareImage }],
    },
  };
}

export function Document({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} dir={dirOf(lang)} className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={BEFORE_PAINT} />
      </head>
      <body>
        {children}
        <OfflineCopy lang={lang} />
        {/* Visit counts, without cookies. Only where Vercel serves the site: elsewhere its script is not there to load. */}
        {process.env.VERCEL && <Stats />}
      </body>
    </html>
  );
}

/** The game, with a description of it for search engines. */
export async function GamePage({ lang, mode, scenario = null }: Place) {
  await loadLocale(lang);
  const game = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: "AIRPORT 24H",
    // How the name gets typed by someone who only heard it.
    alternateName: ["Airport 24H", "Airport 24 Hours", "에어포트 24H"],
    description: metaDescription(lang, null),
    ...(SITE_URL
      ? { url: new URL(gamePath(lang), SITE_URL).href, image: new URL("/opengraph-image.jpg", SITE_URL).href }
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
      <LocalizedGame lang={lang} mode={mode} scenario={scenario} />
    </>
  );
}
