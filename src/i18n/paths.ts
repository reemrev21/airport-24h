/**
 * Where the game lives. English is the site's root and each other language has a
 * one-word path, lower case as addresses usually are. Under either, each mode has
 * an address of its own (/endless, /ko/endless): the first screen with that mode up.
 * A scenario has one under its mode (/ko/scenario/storm), and a game being played
 * is at /play under whichever it was started from (/ko/endless/play).
 */
import type { ScenarioId } from "@/sim/modes";
import type { ModeId } from "@/sim/types";
import { LANGS, type Lang } from "./text";

/** The languages with a path segment of their own, by that segment. */
export const LANG_SLUGS: Record<string, Lang> = Object.fromEntries(
  LANGS.filter((l) => l !== "en").map((l) => [l.toLowerCase(), l]),
);

/** Every mode; its id is its path segment, in every language. */
export const MODE_SLUGS: readonly ModeId[] = ["tutorial", "endless", "career", "scenario", "sandbox", "observe"];

/** Every scenario; its id is its path segment under /scenario. */
export const SCENARIO_SLUGS: readonly ScenarioId[] = ["snow", "mayday", "fog", "wind", "storm", "birds", "divert"];

/** The last segment of a game in progress. Not served: asked for afresh, it leads back to where the game was started. */
export const PLAY = "play";

/** What an address shows: a language, and a mode or (null) the first screen as it comes. */
export interface Place {
  lang: Lang;
  mode: ModeId | null;
  /** The scenario put up, where the address names one. */
  scenario?: ScenarioId | null;
  /** A game is being played. */
  play?: boolean;
}

function own<V>(map: Record<string, V>, key: string | undefined): V | null {
  return key !== undefined && Object.hasOwn(map, key) ? (map[key] ?? null) : null;
}

function modeOf(slug: string | undefined): ModeId | null {
  return MODE_SLUGS.find((m) => m === slug) ?? null;
}

/** The address of the game in `lang`, with `mode` up, and `scenario` if that is the mode. */
export function gamePath(lang: Lang, mode: ModeId | null = null, scenario: ScenarioId | null = null): string {
  const parts = [lang === "en" ? null : lang.toLowerCase(), mode, mode === "scenario" ? scenario : null].filter(Boolean);
  return `/${parts.join("/")}`;
}

/** The address of `place`, a game in progress included. Only a mode can be played. */
export function placePath({ lang, mode, scenario, play }: Place): string {
  const menu = gamePath(lang, mode, scenario);
  return play && mode ? `${menu}/${PLAY}` : menu;
}

/** Every address the site serves the game at, in `lang`. */
export function gamePaths(lang: Lang): string[] {
  return [
    gamePath(lang),
    ...MODE_SLUGS.map((m) => gamePath(lang, m)),
    ...SCENARIO_SLUGS.map((s) => gamePath(lang, "scenario", s)),
  ];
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
  const langSlug = own(LANG_SLUGS, parts[0]);
  const lang = langSlug ?? "en";
  const rest = langSlug ? parts.slice(1) : parts;
  if (rest.length === 0) return { lang, mode: null, scenario: null, play: false };
  const mode = modeOf(rest[0]);
  if (!mode) return null;
  const play = rest.length > 1 && rest[rest.length - 1] === PLAY;
  const under = rest.slice(1, play ? -1 : undefined);
  if (under.length === 0) return { lang, mode, scenario: null, play };
  const scenario = mode === "scenario" ? (SCENARIO_SLUGS.find((s) => s === under[0]) ?? null) : null;
  return under.length === 1 && scenario ? { lang, mode, scenario, play } : null;
}
