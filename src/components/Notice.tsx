"use client";
import { type ReactNode, useEffect } from "react";
import { useLang } from "@/client/lang";
import { useTheme } from "@/client/theme";
import { loadLocale } from "@/i18n/locales";
import { placeOfPath } from "@/i18n/paths";

/** A full-screen card for when there is no game to show: an error, or a wrong address. */
export function Notice({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  // These screens can be the first thing on the page, so they pick up the player's settings themselves.
  useEffect(() => useTheme.getState().load(), []);
  useEffect(() => {
    const { load } = useLang.getState();
    // At one of the game's addresses the card reads in that address's language, like the page it
    // stands in for; anywhere else (a wrong address) in the player's saved choice, or the browser's.
    const at = placeOfPath(location.pathname);
    if (!at) return load();
    void loadLocale(at.lang).then(
      () => load(at.lang),
      () => load(),
    );
  }, []);
  return (
    <main className="notice">
      <div className="overlay-card">
        <h1 className="overlay-title">{title}</h1>
        <p className="overlay-sub">{body}</p>
        <div className="overlay-actions">{children}</div>
      </div>
    </main>
  );
}
