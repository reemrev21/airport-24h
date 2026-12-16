/**
 * Where the game lives. English is the site's root and each other language has a
 * one-word path, lower case as addresses usually are. Under either, each mode has
 * an address of its own (/endless, /ko/endless): the first screen with that mode up.
 */
import type { ModeId } from "@/sim/types";
import { LANGS, type Lang } from "./text";

/** The languages with a path segment of their own, by that segment. */
export const LANG_SLUGS: Record<string, Lang> = Object.fromEntries(
  LANGS.filter((l) => l !== "en").map((l) => [l.toLowerCase(), l]),
);

/** Every mode; its id is its path segment, in every language. */
export const MODE_SLUGS: readonly ModeId[] = ["tutorial", "endless", "career", "scenario", "sandbox", "observe"];

/** What an address shows: a language, and a mode or (null) the first screen as it comes. */
export interface Place {
  lang: Lang;
  mode: ModeId | null;
}

function own<V>(map: Record<string, V>, key: string | undefined): V | null {
  return key !== undefined && Object.hasOwn(map, key) ? (map[key] ?? null) : null;
}

function modeOf(slug: string | undefined): ModeId | null {
  return MODE_SLUGS.find((m) => m === slug) ?? null;
}

/** The address of the game in `lang`, with `mode` up. */
export function gamePath(lang: Lang, mode: ModeId | null = null): string {
  const parts = [lang === "en" ? null : lang.toLowerCase(), mode].filter(Boolean);
  return `/${parts.join("/")}`;
}

/** The address of the page of licences, in `lang`. Not the game's: a page of its own. */
export function licensesPath(lang: Lang): string {
  return `${lang === "en" ? "" : `/${lang.toLowerCase()}`}/licenses`;
}

/** The address of the privacy page, in `lang`. */
export function privacyPath(lang: Lang): string {
  return `${lang === "en" ? "" : `/${lang.toLowerCase()}`}/privacy`;
}

/** The address of the web app manifest in `lang`: what the game is called and where it starts, once installed. */
export function manifestPath(lang: Lang): string {
  return `/manifest/${lang.toLowerCase()}.webmanifest`;
}

/** What a path is the address of; null if it is not the game's. */
export function placeOfPath(pathname: string): Place | null {
  const parts = pathname.split("/").filter(Boolean);
  const lang = own(LANG_SLUGS, parts[0]);
  const rest = lang ? parts.slice(1) : parts;
  if (rest.length === 0) return { lang: lang ?? "en", mode: null };
  const mode = modeOf(rest[0]);
  return rest.length === 1 && mode ? { lang: lang ?? "en", mode } : null;
}
