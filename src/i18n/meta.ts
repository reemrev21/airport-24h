/** What a page calls itself, in the browser tab and to search engines. */
import type { ScenarioId } from "@/sim/modes";
import type { ModeId } from "@/sim/types";
import { translate } from "./format";
import type { Lang } from "./text";

/** A scenario's page goes by the scenario's name; a mode's by the mode's. */
export function metaTitle(lang: Lang, mode: ModeId | null, scenario: ScenarioId | null = null): string {
  if (!mode) return translate(lang, "ui.meta.title");
  const name = mode === "scenario" && scenario ? (`mode.scenario.${scenario}.title` as const) : (`mode.title.${mode}` as const);
  return translate(lang, "ui.meta.modeTitle", { mode: translate(lang, name) });
}

export function metaDescription(lang: Lang, mode: ModeId | null, scenario: ScenarioId | null = null): string {
  const game = translate(lang, "ui.meta.description");
  if (!mode) return game;
  const line = mode === "scenario" && scenario ? (`mode.scenario.${scenario}.brief` as const) : (`ui.menu.line.${mode}` as const);
  return `${translate(lang, line)} ${game}`;
}
