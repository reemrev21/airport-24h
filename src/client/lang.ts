"use client";
/**
 * The player's language. Each language has addresses of its own (/, /ko, /ja …)
 * and the page arrives already worded in it; picking another one rewords the
 * screen in place and moves the address along, without a reload.
 */
import { createContext, useContext, useMemo } from "react";
import { create } from "zustand";
import type { MsgKey } from "@/i18n/catalog";
import { readdress, retitle } from "./address";
import { translate, words } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { dirOf, LANGS, matchLang, type Lang, type Text, type Words } from "@/i18n/text";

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

function apply(lang: Lang, move: boolean): void {
  document.documentElement.lang = lang;
  document.documentElement.dir = dirOf(lang);
  if (move) readdress({ lang });
  retitle(lang);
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
  apply(lang, move);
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
/** The language on screen. */
export function usePlayerLang(): Lang {
  const picked = useLang((s) => s.lang);
  const page = useContext(PageLang);
  return picked ?? page;
}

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
