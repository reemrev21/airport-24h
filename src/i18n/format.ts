import { CATALOG, type MsgKey } from "./catalog";
import type { Lang, Params, Text, Words } from "./text";

/** Fills a message into words in `lang`. */
export function translate(lang: Lang, k: MsgKey, p?: Text["p"]): string {
  const template = CATALOG[k][lang];
  const params: Params = {};
  if (p) for (const [name, v] of Object.entries(p)) params[name] = typeof v === "object" ? words(lang, v) : v;
  if (typeof template === "function") return template(params);
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in params ? String(params[name]) : slot));
}

/** A message or a plain string, in words. */
export function words(lang: Lang, w: Words): string {
  return typeof w === "string" ? w : translate(lang, w.k, w.p);
}

/** English plural: `plural(2, "flight")` → "2 flights". */
export function plural(n: number | string, one: string, many = `${one}s`): string {
  return `${n} ${Number(n) === 1 ? one : many}`;
}
