/**
 * Language-neutral text. The simulation runs in a worker and knows nothing
 * of the player's language, so whatever it says (log lines, goals, results,
 * refusals) travels as a message key plus arguments and is put into words
 * on the main thread — which also lets a language switch reword what is
 * already on screen.
 */
import type { MsgKey } from "./catalog";

/** Languages every message is written in, side by side in the catalog. */
export type BaseLang = "ko" | "en";
/** Every language on offer; the others each have a file of their own (catalog/locales). */
export type Lang = BaseLang | "ja" | "zh-Hans" | "zh-Hant" | "es";
export const LANGS: readonly Lang[] = ["en", "ko", "ja", "zh-Hans", "zh-Hant", "es"];

/** Each language by its own name. */
export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  ko: "한국어",
  ja: "日本語",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  es: "Español",
};

/** Languages written right to left. None yet; one added here turns the whole page round (<html dir>). */
const RTL: readonly Lang[] = [];

/** The way `lang` is written across the page. */
export function dirOf(lang: Lang): "ltr" | "rtl" {
  return RTL.includes(lang) ? "rtl" : "ltr";
}

export function isBaseLang(lang: Lang): lang is BaseLang {
  return lang === "ko" || lang === "en";
}

/**
 * The language to offer someone whose browser asks for `tags` (most wanted
 * first, as in navigator.languages); English when none is on offer.
 */
export function matchLang(tags: readonly string[]): Lang {
  for (const raw of tags) {
    const tag = raw.toLowerCase();
    const primary = tag.split("-")[0];
    if (primary === "zh") {
      // Traditional script by name, or by the regions that write it.
      return /hant|-(tw|hk|mo)\b/.test(tag) ? "zh-Hant" : "zh-Hans";
    }
    const found = LANGS.find((l) => l === primary);
    if (found) return found;
  }
  return "en";
}

/** An argument: a value as it is (a callsign, a count) or a nested message. */
export type Arg = string | number | Text;

export interface Text {
  k: MsgKey;
  p?: Record<string, Arg>;
}

/** Shorthand for a message. */
export function tx(k: MsgKey, p?: Record<string, Arg>): Text {
  return p ? { k, p } : { k };
}

/** Plain strings pass through: callsigns, numbers already formatted, "–". */
export type Words = Text | string;

/** Arguments as a template function sees them: nested messages already in words. */
export type Params = Record<string, string | number>;

/** A catalog entry: a template with `{name}` slots, or a function for grammar a template can't do. */
export type Template = string | ((p: Params) => string);
export type Entry = Record<BaseLang, Template>;
