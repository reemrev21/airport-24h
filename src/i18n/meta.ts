/** What a page calls itself, in the browser tab and to search engines. */
import type { ModeId } from "@/sim/types";
import { translate } from "./format";
import type { Lang } from "./text";

export function metaTitle(lang: Lang, mode: ModeId | null): string {
  return mode
    ? translate(lang, "ui.meta.modeTitle", { mode: translate(lang, `mode.title.${mode}`) })
    : translate(lang, "ui.meta.title");
}

export function metaDescription(lang: Lang, mode: ModeId | null): string {
  const game = translate(lang, "ui.meta.description");
  return mode ? `${translate(lang, `ui.menu.line.${mode}`)} ${game}` : game;
}
