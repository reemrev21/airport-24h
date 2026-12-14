"use client";
/**
 * The player's language. Korean or English; the first visit follows the
 * browser, after that the choice is saved.
 */
import { useMemo } from "react";
import { create } from "zustand";
import type { MsgKey } from "@/i18n/catalog";
import { translate, words } from "@/i18n/format";
import { LANGS, type Lang, type Text, type Words } from "@/i18n/text";

const KEY = "airport24h.lang";

interface LangSettings {
  lang: Lang;
  set: (lang: Lang) => void;
  /** Read the saved (or browser) language; call once on the client after mount. */
  load: () => void;
}

function apply(lang: Lang): void {
  document.documentElement.lang = lang;
}

export const useLang = create<LangSettings>((set) => ({
  lang: "ko",
  set: (lang) => {
    set({ lang });
    apply(lang);
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      // Private mode or storage full: the choice just isn't remembered.
    }
  },
  load: () => {
    let lang: Lang = navigator.language.toLowerCase().startsWith("ko") ? "ko" : "en";
    try {
      const v = localStorage.getItem(KEY) as Lang | null;
      if (v && LANGS.includes(v)) lang = v;
    } catch {
      // Keep the browser's language.
    }
    set({ lang });
    apply(lang);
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
