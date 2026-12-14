/**
 * Every message, by key, in each language. Split by where the words are
 * used; keys are prefixed the same way (`sim.`, `ui.`, `mode.`, `tut.`, `guide.`, `advice.`).
 */
import type { Entry } from "../text";
import { GUIDE } from "./guide";
import { MODES } from "./modes";
import { SIM } from "./sim";
import { TUTORIAL } from "./tutorial";
import { UI } from "./ui";

export const CATALOG = { ...SIM, ...MODES, ...UI, ...TUTORIAL, ...GUIDE } satisfies Record<string, Entry>;

export type MsgKey = keyof typeof CATALOG;
