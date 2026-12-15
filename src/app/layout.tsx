import type { Metadata, Viewport } from "next";
import { B612, B612_Mono } from "next/font/google";
import { InlineScript } from "@/components/InlineScript";
import "./globals.css";

const sans = B612({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = B612_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-mono", display: "swap" });

const TITLE = "AIRPORT 24H — Real-Time Airport Control Simulator";
const DESCRIPTION =
  "One runway, four gates. Run an airport's day, from landing to takeoff. " +
  "활주로 하나, 게이트 네 개. 착륙부터 이륙까지 공항의 하루를 관제하세요.";
/** The site's public address, for absolute links in share cards. Unset, Next.js falls back to the deployment's own. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "AIRPORT 24H",
  keywords: ["airport game", "air traffic control", "ATC simulator", "tower control", "browser game", "공항 게임", "관제 시뮬레이터"],
  openGraph: {
    type: "website",
    url: "/",
    siteName: "AIRPORT 24H",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_US",
    alternateLocale: ["ko_KR", "ja_JP", "zh_CN", "zh_TW", "es_ES"],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#14202c",
  viewportFit: "cover",
};

/**
 * Applies the saved colour theme before the first paint, so a reload does not flash the
 * default one. Key and names as in src/client/theme.ts.
 */
const SAVED_THEME =
  '(function(){try{var t=localStorage.getItem("airport24h.theme");' +
  'if(t==="paper"||t==="board")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={SAVED_THEME} />
      </head>
      <body>{children}</body>
    </html>
  );
}
