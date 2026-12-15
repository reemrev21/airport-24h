/**
 * Languages beyond Korean and English. Each is one file with every message,
 * fetched the first time the player picks it, so nobody downloads five
 * languages to read one.
 */
import type { MsgKey } from "./catalog";
import { isBaseLang, type BaseLang, type Lang, type Template } from "./text";

/** Every message in one language. */
export type Locale = Record<MsgKey, Template>;

type Extra = Exclude<Lang, BaseLang>;

const LOADERS: Record<Extra, () => Promise<Locale>> = {
  ja: () => import("./catalog/locales/ja").then((m) => m.JA),
  "zh-Hans": () => import("./catalog/locales/zhHans").then((m) => m.ZH_HANS),
  "zh-Hant": () => import("./catalog/locales/zhHant").then((m) => m.ZH_HANT),
  es: () => import("./catalog/locales/es").then((m) => m.ES),
};

const loaded: Partial<Record<Lang, Locale>> = {};

/** Fetches `lang`'s words if they aren't here yet; Korean and English always are. */
export async function loadLocale(lang: Lang): Promise<void> {
  if (isBaseLang(lang) || loaded[lang]) return;
  loaded[lang] = await LOADERS[lang]();
}

/** `lang`'s words, once loaded. */
export function locale(lang: Lang): Locale | undefined {
  return loaded[lang];
}
