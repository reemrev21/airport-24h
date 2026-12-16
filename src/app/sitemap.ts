import type { MetadataRoute } from "next";
import { langPath } from "@/i18n/paths";
import { LANGS } from "@/i18n/text";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** The game is one page, at one address per language. Without a public address there is nothing absolute to list. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const at = (path: string) => new URL(path, SITE_URL).href;
  const languages = { ...Object.fromEntries(LANGS.map((l) => [l, at(langPath(l))])), "x-default": at("/") };
  return LANGS.map((l) => ({
    url: at(langPath(l)),
    changeFrequency: "monthly",
    priority: l === "en" ? 1 : 0.8,
    alternates: { languages },
  }));
}
