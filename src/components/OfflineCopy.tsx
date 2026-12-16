"use client";
import { useEffect } from "react";
import { gamePath, licensesPath, manifestPath, MODE_SLUGS, privacyPath } from "@/i18n/paths";
import type { Lang } from "@/i18n/text";

/**
 * Registers the service worker (public/sw.js) that keeps a copy of the game for playing
 * without a connection. Not in development, where saved files would hide changes.
 */
export function OfflineCopy({ lang }: { lang: Lang }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let live = true;
    const warm = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        const { active } = await navigator.serviceWorker.ready;
        if (!live || !active) return;
        // What this page loaded before the worker could see it.
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin));
        // And the game's other addresses in this language: installed, it opens at the first of them.
        const games = [gamePath(lang), ...MODE_SLUGS.map((m) => gamePath(lang, m))];
        const pages = [...games, manifestPath(lang), privacyPath(lang), licensesPath(lang)];
        active.postMessage({ type: "warm", urls: [location.pathname, ...pages, ...urls] });
      } catch {
        // Private windows and old browsers go without; the game works online all the same.
      }
    };
    if (document.readyState === "complete") void warm();
    else addEventListener("load", () => void warm(), { once: true });
    return () => {
      live = false;
    };
  }, [lang]);
  return null;
}
