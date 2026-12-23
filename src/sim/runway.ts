/** The runway itself: snow cover, closures and the direction in use. */
import { type Text, tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { RUNWAYS } from "./airport";
import { goAround } from "./approach";
import { simClock } from "./clock";
import {
  RUNWAY_CHANGE_MIN,
  SNOW_BUILDUP,
  SNOW_CLEARING_AT,
  SNOW_CLEARING_FORCED,
  SNOW_MELT,
} from "./constants";
import type { TaxiGraph } from "./graph";
import { dist2d } from "./motion";
import { emergencyActive, listAircraft, log, runwayOccupants, type SimState } from "./state";
import type { Phase, RunwayClosure, RunwayId } from "./types";
import { headwind, TAILWIND_LIMIT, windLabel } from "./weather";

/** Phases that keep a runway change from happening yet. */
const BLOCKS_RUNWAY_CHANGE: ReadonlySet<Phase> = new Set([
  "FINAL",
  "LANDING",
  "TAXI_IN",
  "AWAITING_GATE",
  "LINE_UP",
  "TAKEOFF_ROLL",
]);

// ── Snow and closures ─────────────────────────────────────────────────────────

/** Snow builds on the runway while it snows and melts after; deep snow closes it for clearing. */
export function updateSnow(state: SimState, dt: number): void {
  if (state.runwayClosure?.kind === "SNOW_REMOVAL") {
    state.runwaySnow = Math.max(0, state.runwaySnow - state.snowClearRate * dt);
    return;
  }
  if (state.weather.kind === "SNOW") state.runwaySnow = Math.min(1, state.runwaySnow + dt / SNOW_BUILDUP);
  else state.runwaySnow = Math.max(0, state.runwaySnow - dt / SNOW_MELT);
  if (state.runwaySnow < SNOW_CLEARING_AT || !runwayInspectionPossible(state)) return;
  // The ploughs go out between arrivals unless the cover gets too deep to wait.
  const inbound = listAircraft(state).some((a) => a.phase === "FINAL" || (a.clearedToLand && !a.onGround));
  if (!inbound || state.runwaySnow >= SNOW_CLEARING_FORCED) {
    // A bigger plough fleet clears the runway in half the time.
    const duration = state.eventRng.range(50, 80) * (state.facilities.has("SNOW_FLEET") ? 0.5 : 1);
    state.snowClearRate = state.runwaySnow / duration;
    closeRunway(state, "SNOW_REMOVAL", tx("sim.reason.snowOnRunway"), state.time + duration);
  }
}

export function runwayInspectionPossible(state: SimState): boolean {
  if (state.runwayClosure || state.runwayChange || emergencyActive(state)) return false;
  if (runwayOccupants(state).length > 0) return false;
  return !listAircraft(state).some((a) => a.phase === "LINE_UP" || a.phase === "TAKEOFF_ROLL" || a.phase === "LANDING");
}

/** Closes the runway in use and sends approaching traffic around. */
export function closeRunway(state: SimState, kind: RunwayClosure["kind"], reason: Text, until: number): void {
  state.runwayClosure = { kind, reason, until };
  log(
    state,
    "alert",
    tx("sim.runwayClosed", { reason, rwy: state.runway, work: tx(`sim.closure.work.${kind}`), until: simClock(until) }),
    [],
  );
  for (const ac of listAircraft(state)) {
    if (ac.phase === "FINAL") goAround(state, ac, tx("sim.reason.runwayClosed"));
    else if (ac.clearedToLand) {
      ac.clearedToLand = false;
      log(state, "warn", tx("sim.landingCancelledClosed", { cs: ac.callsign }), [ac.id]);
    }
  }
}

/** Reopens the runway once the closure has run its time. */
export function reopenRunway(state: SimState): void {
  const closure = state.runwayClosure;
  if (closure && state.time >= closure.until) {
    state.runwayClosure = null;
    if (closure.kind === "SNOW_REMOVAL") state.runwaySnow = 0;
    log(
      state,
      "info",
      tx("sim.runwayReopened", { rwy: state.runway, done: tx(`sim.closure.done.${closure.kind}`) }),
      [],
    );
  }
}

// ── Direction ─────────────────────────────────────────────────────────────────

/** 09 unless its tailwind is over the limit. */
function preferredRunway(state: SimState): RunwayId {
  return headwind(state.weather, RUNWAYS["09"].course) >= -TAILWIND_LIMIT ? "09" : "27";
}

/**
 * Announces a change of direction when the wind turns, holds new landings,
 * and turns the field around once nothing is using the runway.
 */
export function updateRunwayDirection(state: SimState): void {
  const want = preferredRunway(state);
  if (want === state.runway) {
    if (state.runwayChange) {
      state.runwayChange = null;
      log(state, "info", tx("sim.windEased", { rwy: state.runway }), []);
    }
    return;
  }
  if (!state.runwayChange) {
    state.runwayChange = { to: want, since: state.time };
    log(
      state,
      "alert",
      tx("sim.runwayChangeAnnounced", { wind: windLabel(state.weather), rwy: want }),
      [],
    );
    for (const ac of listAircraft(state)) {
      if (ac.clearedToLand && ac.phase === "APPROACH") {
        ac.clearedToLand = false;
        log(state, "warn", tx("sim.landingCancelledChange", { cs: ac.callsign }), [ac.id]);
      }
    }
    return;
  }
  if (state.time - state.runwayChange.since < RUNWAY_CHANGE_MIN) return;
  if (listAircraft(state).some((a) => BLOCKS_RUNWAY_CHANGE.has(a.phase))) return;
  if (runwayOccupants(state).length > 0) return;

  const next = RUNWAYS[want];
  const graph = state.layout.graphs[want];
  const reroutes = new Map<Aircraft, string[]>();
  for (const ac of listAircraft(state)) {
    if (ac.phase !== "TAXI_OUT" && ac.phase !== "HOLD_SHORT") continue;
    const route = rerouteFrom(state, graph, ac, next.holdShort);
    if (!route) return;
    reroutes.set(ac, route);
  }

  state.runway = want;
  state.runwayChange = null;
  for (const [ac, route] of reroutes) {
    ac.route = route;
    ac.phase = "TAXI_OUT";
  }
  log(state, "alert", tx("sim.runwayChanged", { rwy: want }), []);
}

/** Cheapest way to `goal` in `graph` from somewhere near the aircraft. */
function rerouteFrom(state: SimState, graph: TaxiGraph, ac: Aircraft, goal: string): string[] | null {
  let best: string[] | null = null;
  let bestCost = Infinity;
  for (const node of graph.nodes.values()) {
    const d = dist2d(ac.x, ac.y, node.x, node.y);
    if (d > 400) continue;
    const path = node.id === goal ? [goal] : graph.findPath(node.id, goal);
    if (!path) continue;
    let len = 0;
    for (let i = 1; i < path.length; i++) {
      const a = graph.node(path[i - 1]!);
      const b = graph.node(path[i]!);
      len += dist2d(a.x, a.y, b.x, b.y);
    }
    const cost = d * 1.5 + len;
    if (cost < bestCost) {
      bestCost = cost;
      best = path;
    }
  }
  return best;
}
