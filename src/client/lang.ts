"use client";
/**
 * The player's language. Each language has an address of its own (/, /ko, /ja …)
 * and the page arrives already worded in it; picking another one rewords the
 * screen in place and moves the address along, without a reload.
 */
import { createContext, useContext, useMemo } from "react";
import { create } from "zustand";
import type { MsgKey } from "@/i18n/catalog";
import { translate, words } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { langOfPath, langPath } from "@/i18n/paths";
import { LANGS, matchLang, type Lang, type Text, type Words } from "@/i18n/text";

const KEY = "airport24h.lang";

/** The language of the address the page was served at; English where there is none (an error, a wrong address). */
export const PageLang = createContext<Lang>("en");

interface LangSettings {
  /** Null until `load`: the page's own language is on screen. */
  lang: Lang | null;
  /** The player picks a language: saved, and the address follows. */
  set: (lang: Lang) => void;
  /**
   * Call once on the client after mount. A page with a language of its own passes it;
   * one without (an error, a wrong address) takes the saved choice, or else the browser's.
   */
  load: (page?: Lang) => void;
}

function apply(lang: Lang): void {
  document.documentElement.lang = lang;
  title = translate(lang, "ui.meta.title");
  document.title = title;
  // The framework may write the served page's title again; put ours back when it does.
  titleWatch ??= watchTitle();
}

/** Moves the address to `lang`'s, if this is a page that has one per language. */
function readdress(lang: Lang): void {
  if (langOfPath(location.pathname) === null) return;
  const path = langPath(lang);
  if (path !== location.pathname) history.replaceState(history.state, "", path + location.search + location.hash);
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

async function switchTo(lang: Lang, set: (s: { lang: Lang }) => void, move: boolean): Promise<void> {
  wanted = lang;
  try {
    await loadLocale(lang);
  } catch {
    // Offline or a failed download: stay in the language on screen.
    return;
  }
  if (wanted !== lang) return;
  set({ lang });
  apply(lang);
  if (move) readdress(lang);
}

export const useLang = create<LangSettings>((set, get) => ({
  lang: null,
  set: (lang) => {
    remember(lang);
    void switchTo(lang, set, true);
  },
  load: (page) => {
    if (get().lang) return;
    if (page) {
      // Served in this language, words included: nothing to fetch or reword.
      set({ lang: page });
      return;
    }
    let lang = matchLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
    try {
      const v = localStorage.getItem(KEY) as Lang | null;
      if (v && LANGS.includes(v)) lang = v;
    } catch {
      // Keep the browser's language.
    }
    void switchTo(lang, set, false);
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
  const page = useContext(PageLang);
  const lang = useLang((s) => s.lang) ?? page;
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
  return translate(useLang.getState().lang ?? "en", k, p);
}
