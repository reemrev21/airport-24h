import type { Metadata } from "next";
import { GameShell } from "@/components/GameShell";

/** One address for the game, whatever query string a link carries. */
export const metadata: Metadata = { alternates: { canonical: "/" } };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** Describes the game to search engines (schema.org). */
const GAME = {
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: "AIRPORT 24H",
  description:
    "Real-time airport control simulator. One runway, four gates: run an airport's day, from landing to takeoff.",
  ...(SITE_URL ? { url: new URL("/", SITE_URL).href, image: new URL("/opengraph-image.jpg", SITE_URL).href } : {}),
  genre: ["Simulation", "Strategy"],
  gamePlatform: "Web browser",
  applicationCategory: "Game",
  operatingSystem: "Any",
  playMode: "SinglePlayer",
  inLanguage: ["en", "ko", "ja", "zh-Hans", "zh-Hant", "es"],
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(GAME).replace(/</g, "\\u003c") }}
      />
      <GameShell />
    </>
  );
}
