"use client";
import { type AirportLayout, airportLayout, drawableEdges } from "@/sim/airport";
import type { FacilityId } from "@/sim/types";
import { useGame } from "./store";

const cache = new Map<string, AirportLayout>();

/** The field a set of facilities makes; one shared object per layout. */
export function layoutFor(facilities: readonly FacilityId[] | null | undefined): AirportLayout {
  const extraGates = facilities?.includes("EXTRA_GATES") ?? false;
  const heavyGate = facilities?.includes("HEAVY_GATE") ?? false;
  const key = `${extraGates}|${heavyGate}`;
  let layout = cache.get(key);
  if (!layout) {
    layout = airportLayout({ extraGates, heavyGate });
    cache.set(key, layout);
  }
  return layout;
}

type Edges = ReturnType<typeof drawableEdges>;
const edges = new WeakMap<AirportLayout, Edges>();

/** The taxiway segments to draw for a layout, computed once. */
export function edgesFor(layout: AirportLayout): Edges {
  let out = edges.get(layout);
  if (!out) {
    out = drawableEdges(layout);
    edges.set(layout, out);
  }
  return out;
}

const NONE: FacilityId[] = [];

/** The layout of the airport the current session runs on. */
export function useLayout(): AirportLayout {
  const facilities = useGame((s) => s.snapshot?.facilities ?? NONE);
  return layoutFor(facilities);
}
