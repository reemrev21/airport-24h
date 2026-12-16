/**
 * The web app manifest, one per language (/manifest/ko.webmanifest): installed from the Korean
 * page, the game is described in Korean and opens at the Korean address.
 */
import type { MetadataRoute } from "next";
import { translate } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { gamePath, manifestPath } from "@/i18n/paths";
import { dirOf, LANGS, type Lang } from "@/i18n/text";

const FILES: Record<string, Lang> = Object.fromEntries(LANGS.map((l) => [manifestPath(l).split("/").pop()!, l]));

export function generateStaticParams() {
  return Object.keys(FILES).map((file) => ({ file }));
}
export const dynamicParams = false;

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const lang = Object.hasOwn(FILES, file) ? FILES[file] : undefined;
  if (!lang) return new Response(null, { status: 404 });
  await loadLocale(lang);
  const manifest: MetadataRoute.Manifest = {
    name: "AIRPORT 24H",
    short_name: "AIRPORT 24H",
    description: translate(lang, "ui.meta.description"),
    lang,
    dir: dirOf(lang),
    start_url: gamePath(lang),
    display: "standalone",
    background_color: "#14202c",
    theme_color: "#14202c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
