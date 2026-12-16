import type { MetadataRoute } from "next";
import { gamePath, MODE_SLUGS, SCENARIO_SLUGS } from "@/i18n/paths";
import { LANGS } from "@/i18n/text";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** The first screen, each mode and each scenario, in every language. A game in progress (/play) is not a page. Without a public address there is nothing absolute to list. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const at = (path: string) => new URL(path, SITE_URL).href;
  const pages = [
    { mode: null, scenario: null },
    ...MODE_SLUGS.map((mode) => ({ mode, scenario: null })),
    ...SCENARIO_SLUGS.map((scenario) => ({ mode: "scenario" as const, scenario })),
  ];
  return pages.flatMap(({ mode, scenario }) => {
    const languages = {
      ...Object.fromEntries(LANGS.map((l) => [l, at(gamePath(l, mode, scenario))])),
      "x-default": at(gamePath("en", mode, scenario)),
    };
    return LANGS.map((l) => ({
      url: at(gamePath(l, mode, scenario)),
      changeFrequency: "monthly" as const,
      priority: scenario ? 0.5 : mode ? 0.6 : l === "en" ? 1 : 0.8,
      alternates: { languages },
    }));
  });
}
