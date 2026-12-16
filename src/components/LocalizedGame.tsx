"use client";
import dynamic from "next/dynamic";
import { PageLang } from "@/client/lang";
import { loadLocale } from "@/i18n/locales";
import { isBaseLang, type BaseLang, type Lang } from "@/i18n/text";
import { GameShell } from "./GameShell";

/** The game once `lang`'s words are in: the server renders it worded, and the browser waits for the same words before taking over. */
function worded(lang: Exclude<Lang, BaseLang>) {
  return dynamic(async () => {
    await loadLocale(lang);
    return { default: GameShell };
  });
}

const WORDED = {
  ja: worded("ja"),
  "zh-Hans": worded("zh-Hans"),
  "zh-Hant": worded("zh-Hant"),
  es: worded("es"),
};

/** The game as served at `lang`'s address. */
export function LocalizedGame({ lang }: { lang: Lang }) {
  const Game = isBaseLang(lang) ? GameShell : WORDED[lang];
  return (
    <PageLang value={lang}>
      <Game />
    </PageLang>
  );
}
