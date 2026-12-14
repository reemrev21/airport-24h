/**
 * Language-neutral text. The simulation runs in a worker and knows nothing
 * of the player's language, so whatever it says (log lines, goals, results,
 * refusals) travels as a message key plus arguments and is put into words
 * on the main thread — which also lets a language switch reword what is
 * already on screen.
 */
import type { MsgKey } from "./catalog";

export type Lang = "ko" | "en";
export const LANGS: readonly Lang[] = ["ko", "en"];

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
export type Entry = Record<Lang, Template>;
