import type { MetadataRoute } from "next";
import { gamePath, MODE_SLUGS } from "@/i18n/paths";
import { LANGS } from "@/i18n/text";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** The first screen and each mode, in every language. Without a public address there is nothing absolute to list. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const at = (path: string) => new URL(path, SITE_URL).href;
  return [null, ...MODE_SLUGS].flatMap((mode) => {
    const languages = {
      ...Object.fromEntries(LANGS.map((l) => [l, at(gamePath(l, mode))])),
      "x-default": at(gamePath("en", mode)),
    };
    return LANGS.map((l) => ({
      url: at(gamePath(l, mode)),
      changeFrequency: "monthly" as const,
      priority: mode ? 0.6 : l === "en" ? 1 : 0.8,
      alternates: { languages },
    }));
  });
}
