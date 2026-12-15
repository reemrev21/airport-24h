"use client";
/**
 * Whether the game is in its stacked phone layout: the strip rack under the
 * view. Mirrors the stacked-layout media query in globals.css; landscape
 * phones keep the rack on the left.
 */
import { useSyncExternalStore } from "react";

const STACKED = "(max-width: 800px) and (orientation: portrait), (max-width: 800px) and (min-height: 521px)";

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(STACKED);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function stacked(): boolean {
  return window.matchMedia(STACKED).matches;
}

export function useStackedLayout(): boolean {
  return useSyncExternalStore(subscribe, stacked, () => false);
}
