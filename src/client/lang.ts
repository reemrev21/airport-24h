"use client";
/**
 * The player's language. The first visit follows the browser, after that
 * the choice is saved.
 */
import { useMemo } from "react";
import { create } from "zustand";
import type { MsgKey } from "@/i18n/catalog";
import { translate, words } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { LANGS, matchLang, type Lang, type Text, type Words } from "@/i18n/text";

const KEY = "airport24h.lang";

interface LangSettings {
  lang: Lang;
  set: (lang: Lang) => void;
  /** Read the saved (or browser) language; call once on the client after mount. */
  load: () => void;
}

function apply(lang: Lang): void {
  const root = document.documentElement;
  root.lang = lang;
  // The page arrives worded in English; globals.css keeps it out of sight until the player's language is known.
  root.dataset.lang = "ready";
  title = translate(lang, "ui.meta.title");
  document.title = title;
  // The framework writes its own (English) title once the page finishes loading; put ours back when it does.
  titleWatch ??= watchTitle();
}

let title = "";
let titleWatch: MutationObserver | null = null;

function watchTitle(): MutationObserver {
  const watch = new MutationObserver(() => {
    if (document.title !== title) document.title = title;
  });
  watch.observe(document.head, { childList: true, subtree: true, characterData: true });
  return watch;
}

function remember(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Private mode or storage full: the choice just isn't remembered.
  }
}

/** The latest language asked for: a slow download must not override a later pick. */
let wanted: Lang | null = null;

async function switchTo(lang: Lang, set: (s: { lang: Lang }) => void): Promise<void> {
  wanted = lang;
  try {
    await loadLocale(lang);
  } catch {
    // Offline or a failed download: stay in the language on screen.
    if (wanted === lang) apply(useLang.getState().lang);
    return;
  }
  if (wanted !== lang) return;
  set({ lang });
  apply(lang);
}

export const useLang = create<LangSettings>((set) => ({
  lang: "en",
  set: (lang) => {
    remember(lang);
    void switchTo(lang, set);
  },
  load: () => {
    let lang = matchLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
    try {
      const v = localStorage.getItem(KEY) as Lang | null;
      if (v && LANGS.includes(v)) lang = v;
    } catch {
      // Keep the browser's language.
    }
    void switchTo(lang, set);
  },
}));

export interface T {
  (k: MsgKey, p?: Text["p"]): string;
  /** A message from the simulation, or a plain string. */
  w: (w: Words) => string;
  lang: Lang;
}

/** Words in the player's language: `t("ui.pause")`, `t.w(event.message)`. */
export function useT(): T {
  const lang = useLang((s) => s.lang);
  return useMemo(
    () =>
      Object.assign((k: MsgKey, p?: Text["p"]) => translate(lang, k, p), {
        w: (w: Words) => words(lang, w),
        lang,
      }),
    [lang],
  );
}

/** Outside React (store, audio): the current language's words. */
export function tNow(k: MsgKey, p?: Text["p"]): string {
  return translate(useLang.getState().lang, k, p);
}
