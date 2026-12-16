/**
 * Where each language lives. English is the site's root; the others each
 * have a one-word path, lower case as addresses usually are.
 */
import { LANGS, type Lang } from "./text";

/** The languages with a path segment of their own, by that segment. */
export const LANG_SLUGS: Record<string, Lang> = Object.fromEntries(
  LANGS.filter((l) => l !== "en").map((l) => [l.toLowerCase(), l]),
);

/** The address of the game in `lang`. */
export function langPath(lang: Lang): string {
  return lang === "en" ? "/" : `/${lang.toLowerCase()}`;
}

/** The language a path is the game's address in; null for any other path. */
export function langOfPath(pathname: string): Lang | null {
  const slug = pathname.replace(/^\/|\/$/g, "");
  if (slug === "") return "en";
  return (Object.hasOwn(LANG_SLUGS, slug) && LANG_SLUGS[slug]) || null;
}
