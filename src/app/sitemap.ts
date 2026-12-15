import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** The game is one page. Without a public address there is nothing absolute to list. */
export default function sitemap(): MetadataRoute.Sitemap {
  return SITE_URL ? [{ url: new URL("/", SITE_URL).href, changeFrequency: "monthly", priority: 1 }] : [];
}
