import { CATALOG, type MsgKey } from "./catalog";
import { locale } from "./locales";
import { isBaseLang, type Lang, type Params, type Text, type Words } from "./text";

/** Fills a message into words in `lang`. */
export function translate(lang: Lang, k: MsgKey, p?: Text["p"]): string {
  // A language still on its way reads in English meanwhile.
  const template = isBaseLang(lang) ? CATALOG[k][lang] : (locale(lang)?.[k] ?? CATALOG[k].en);
  const params: Params = {};
  if (p) for (const [name, v] of Object.entries(p)) params[name] = typeof v === "object" ? words(lang, v) : v;
  if (typeof template === "function") return template(params);
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in params ? String(params[name]) : slot));
}

/** A message or a plain string, in words. */
export function words(lang: Lang, w: Words): string {
  return typeof w === "string" ? w : translate(lang, w.k, w.p);
}

/** The word for a count, by the kinds of count a language tells apart: one and other here, few and many in some. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const RULES: Record<string, Intl.PluralRules> = {};

/** `n` and the word that goes with it in `lang`: `counted("es", 2, { one: "vuelo", other: "vuelos" })` → "2 vuelos". */
export function counted(lang: string, n: number | string | undefined, forms: PluralForms): string {
  const rules = (RULES[lang] ??= new Intl.PluralRules(lang));
  return `${n} ${forms[rules.select(Number(n))] ?? forms.other}`;
}

/** English plural: `plural(2, "flight")` → "2 flights". */
export function plural(n: number | string, one: string, many = `${one}s`): string {
  return counted("en", n, { one, other: many });
}
