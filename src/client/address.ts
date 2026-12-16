"use client";
/**
 * The address bar and the tab title follow what is on screen: the language, the mode
 * (and scenario) up on the first screen, and whether a game is being played. Moved in
 * place, never by loading a page, so a game in progress carries on.
 *
 * Starting a game is the one move that adds to the browser's history, so its Back
 * button leaves the game for the first screen instead of leaving the site.
 */
import { createContext } from "react";
import { metaTitle } from "@/i18n/meta";
import { placeOfPath, placePath, type Place } from "@/i18n/paths";
import type { Lang } from "@/i18n/text";
import type { ScenarioId } from "@/sim/modes";
import type { ModeId } from "@/sim/types";

/** The mode of the address the page was served at; null where the address names none. */
export const PageMode = createContext<ModeId | null>(null);
/** The scenario of that address, where it names one. */
export const PageScenario = createContext<ScenarioId | null>(null);

/** Moves the address, if this page is the game's; returns what it now shows. */
export function readdress(to: Partial<Place>): Place | null {
  const at = placeOfPath(location.pathname);
  if (!at) return null;
  const next = { ...at, ...to };
  const path = placePath(next);
  if (path !== location.pathname) history.replaceState(history.state, "", path + location.search + location.hash);
  return next;
}

function titleOf(at: Place): string {
  return metaTitle(at.lang, at.mode, at.scenario ?? null);
}

let title = "";
let titleWatch: MutationObserver | null = null;

/** Names the tab for the address as it now is, in `lang`. */
export function retitle(lang: Lang): void {
  const at = placeOfPath(location.pathname);
  title = titleOf({ lang, mode: at?.mode ?? null, scenario: at?.scenario });
  document.title = title;
  // The framework may write the served page's title again; put ours back when it does.
  titleWatch ??= watchTitle();
}

function watchTitle(): MutationObserver {
  const watch = new MutationObserver(() => {
    if (document.title !== title) document.title = title;
  });
  watch.observe(document.head, { childList: true, subtree: true, characterData: true });
  return watch;
}

/** The player put `mode` up on the first screen, with `scenario` if one is named. */
export function showMode(mode: ModeId, scenario: ScenarioId | null = null): void {
  const at = readdress({ mode, scenario: mode === "scenario" ? scenario : null, play: false });
  if (at) retitle(at.lang);
}

/** A game started from the first screen: a step forward in the browser's history. */
export function enterPlay(): void {
  const at = placeOfPath(location.pathname);
  if (!at?.mode || at.play) return;
  history.pushState(null, "", placePath({ ...at, play: true }) + location.search + location.hash);
}

/** The player leaves the game for the first screen: a step back, where starting was a step forward. */
export function leavePlay(leave: () => void): void {
  if (placeOfPath(location.pathname)?.play) {
    // Chosen on screen, so there is nothing left to ask when the step back arrives.
    decided = true;
    history.back();
  } else leave();
}

let decided = false;

/**
 * Follows the browser's Back and Forward buttons. `playing` says whether a game is on screen;
 * `ask` gets to keep the player in it (true), and the step back is then undone; `leave` ends it.
 * Going forward to a game that is over leads nowhere, so that step is undone too.
 */
export function followHistory(playing: () => boolean, ask: () => boolean, leave: () => void): () => void {
  const moved = () => {
    const at = placeOfPath(location.pathname);
    if (!at) return;
    const sure = decided;
    decided = false;
    if (playing() && !at.play) {
      if (!sure && ask()) enterPlay();
      else leave();
    }
    else if (!playing() && at.play) readdress({ play: false });
    retitle(at.lang);
  };
  addEventListener("popstate", moved);
  return () => removeEventListener("popstate", moved);
}
