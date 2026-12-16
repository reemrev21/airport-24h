"use client";
/**
 * The address bar and the tab title follow what is on screen: the language, and the
 * mode up on the first screen. Moved in place, never by loading a page, so a game
 * in progress carries on.
 */
import { createContext } from "react";
import { metaTitle } from "@/i18n/meta";
import { gamePath, placeOfPath, type Place } from "@/i18n/paths";
import type { Lang } from "@/i18n/text";
import type { ModeId } from "@/sim/types";

/** The mode of the address the page was served at; null where the address names none. */
export const PageMode = createContext<ModeId | null>(null);

/** Moves the address, if this page is the game's; returns what it now shows. */
export function readdress(to: Partial<Place>): Place | null {
  const at = placeOfPath(location.pathname);
  if (!at) return null;
  const next = { ...at, ...to };
  const path = gamePath(next.lang, next.mode);
  if (path !== location.pathname) history.replaceState(history.state, "", path + location.search + location.hash);
  return next;
}

let title = "";
let titleWatch: MutationObserver | null = null;

/** Names the tab for the address as it now is, in `lang`. */
export function retitle(lang: Lang): void {
  title = metaTitle(lang, placeOfPath(location.pathname)?.mode ?? null);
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

/** The player put `mode` up on the first screen, or started it. */
export function showMode(mode: ModeId): void {
  const at = readdress({ mode });
  if (at) retitle(at.lang);
}
