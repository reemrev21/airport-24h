/**
 * What the game tells its maker: which modes get played and how they end, and what broke.
 * Goes to Vercel Web Analytics, which keeps no cookie and no trace of who the player is.
 * Where the site is not on Vercel there is nowhere to send to, and this does nothing.
 */
import { track } from "@vercel/analytics";

type Facts = Record<string, string | number | boolean | null>;

/** A browser set to ask sites not to track it (Do Not Track, Global Privacy Control) is told nothing about. */
export function optedOut(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
}

export function report(event: "start" | "finish" | "share" | "error", facts: Facts = {}): void {
  try {
    if (optedOut()) return;
    track(event, { lang: document.documentElement.lang || "en", ...facts });
  } catch {
    // Telling of it must never be what breaks the game.
  }
}

/** One fault can fire many times a second: each is told once, and only the first few of a visit. */
const told = new Set<string>();
const MOST = 5;

export function reportError(error: unknown, where: "screen" | "page" | "promise"): void {
  const e = error instanceof Error ? error : null;
  const message = (e ? `${e.name}: ${e.message}` : String(error)).slice(0, 200);
  if (told.has(message) || told.size >= MOST) return;
  told.add(message);
  // The top of the stack says where: file and line, nothing of the player's.
  const at = e?.stack?.split("\n")[1]?.trim().replace(location.origin, "").slice(0, 200) ?? null;
  report("error", { message, at, where, path: location.pathname });
}

/** Faults nothing caught: the page keeps going, so only the report says they happened. */
export function watchErrors(): () => void {
  const onError = (e: ErrorEvent) => reportError(e.error ?? e.message, "page");
  const onRejection = (e: PromiseRejectionEvent) => reportError(e.reason, "promise");
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
