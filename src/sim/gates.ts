/** Gates: who holds which, arriving on stand, and the turnaround until the aircraft is ready to leave. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { simClock } from "./clock";
import { CLOCK_FACTOR, DEICE_TIME } from "./constants";
import { groundTurnToward } from "./motion";
import { log, type SimState, taxiGraph, waitNode } from "./state";
import { followRoute } from "./taxi";
import type { AircraftPerformance, CommandResult, GateId } from "./types";

// ── Assignment ────────────────────────────────────────────────────────────────

/** Gate exists in service (not broken). Occupancy is `gateOwnerOf`. */
export function gateUsable(state: SimState, gate: GateId): boolean {
  return !state.gateOutOfService.has(gate) && !state.gateOwner.get(gate);
}

export function freeGates(state: SimState): GateId[] {
  return state.layout.gateIds.filter((g) => !state.gateOwner.get(g) && !state.gateOutOfService.has(g));
}

export function assignGate(state: SimState, ac: Aircraft, gate: GateId): CommandResult {
  const stand = state.layout.gates[gate];
  if (!stand) return { ok: false, reason: tx("sim.gate.unknown", { gate }) };
  if (ac.perf.code === "A380" && !stand.heavy) {
    return { ok: false, reason: tx("sim.gate.heavyOnly", { gate }) };
  }
  const until = state.gateOutOfService.get(gate);
  if (until !== undefined) return { ok: false, reason: tx("sim.gate.outOfService", { gate, until: simClock(until) }) };
  const owner = state.gateOwner.get(gate);
  if (owner && owner !== ac.id) {
    return { ok: false, reason: tx("sim.gate.inUse", { gate, cs: state.aircraft.get(owner)?.callsign ?? owner }) };
  }
  if (ac.phase === "TAXI_IN" || ac.phase === "AWAITING_GATE") {
    const from = ac.phase === "AWAITING_GATE" ? waitNode(state) : ac.route[0];
    if (!from) return { ok: false, reason: tx("sim.gate.noRouteCalc") };
    const path = taxiGraph(state).findPath(from, stand.node);
    if (!path) return { ok: false, reason: tx("sim.gate.passed", { gate }) };
    ac.route = ac.phase === "AWAITING_GATE" ? path.slice(1) : path;
    ac.phase = "TAXI_IN";
  }
  releaseGate(state, ac);
  ac.gate = gate;
  state.gateOwner.set(gate, ac.id);
  log(state, "info", tx("sim.gateAssigned", { cs: ac.callsign, gate }), [ac.id]);
  return { ok: true };
}

export function releaseGate(state: SimState, ac: Aircraft): void {
  for (const [g, owner] of state.gateOwner) if (owner === ac.id) state.gateOwner.set(g, null);
}

/** Puts broken gates back in service once their repair time is up. */
export function restoreGates(state: SimState): void {
  for (const [gate, until] of state.gateOutOfService) {
    if (state.time >= until) {
      state.gateOutOfService.delete(gate);
      log(state, "info", tx("sim.gateRestored", { gate }), []);
    }
  }
}

// ── On stand ──────────────────────────────────────────────────────────────────

/** Turnaround time of a type at this airport (more ground crew, quicker). */
export function turnaroundOf(state: SimState, perf: AircraftPerformance): number {
  return state.facilities.has("GROUND_CREW") ? Math.round(perf.turnaround * 0.8) : perf.turnaround;
}

export function updateTaxiIn(state: SimState, ac: Aircraft, dt: number): void {
  if (followRoute(state, ac, dt)) arriveTaxiIn(state, ac);
}

function arriveTaxiIn(state: SimState, ac: Aircraft): void {
  const gate = ac.gate ? state.layout.gates[ac.gate] : null;
  if (gate && ac.x === gate.x && ac.y === gate.y) {
    ac.phase = "TURNAROUND";
    ac.clearedToLand = false;
    ac.turnaroundElapsed = 0;
    ac.turnaroundTotal = turnaroundOf(state, ac.perf);
    ac.deiceTime = 0;
    ac.callsign = ac.flight.departureCallsign;
    ac.speed = 0;
    log(
      state,
      "info",
      tx("sim.onStand", { arr: ac.flight.arrivalCallsign, gate: ac.gate ?? "", cs: ac.callsign }),
      [ac.id],
    );
    if (ac.birdStrike === "GATE") {
      ac.birdStrike = null;
      ac.maintenanceDone = true;
      const extra = Math.round(state.eventRng.range(50, 90));
      ac.turnaroundTotal += extra;
      log(
        state,
        "warn",
        tx("sim.birdCheck", { cs: ac.callsign, min: Math.round((extra * CLOCK_FACTOR) / 60) }),
        [ac.id],
      );
    }
  } else {
    ac.phase = "AWAITING_GATE";
    ac.speed = 0;
    log(state, "warn", tx("sim.noGate", { cs: ac.callsign }), [ac.id]);
  }
}

export function updateTurnaround(state: SimState, ac: Aircraft, dt: number): void {
  ac.speed = 0;
  groundTurnToward(ac, Math.PI / 2, dt);
  ac.turnaroundElapsed += dt;
  if (state.weather.kind === "SNOW" && ac.deiceTime === 0 && ac.turnaroundElapsed < ac.turnaroundTotal) {
    const deice = state.facilities.has("SNOW_FLEET") ? DEICE_TIME / 2 : DEICE_TIME;
    ac.deiceTime = deice;
    ac.turnaroundTotal += deice;
    log(
      state,
      "info",
      tx("sim.deice", { cs: ac.callsign, min: Math.round((deice * CLOCK_FACTOR) / 60) }),
      [ac.id],
    );
  }
  if (ac.turnaroundElapsed >= ac.turnaroundTotal) {
    ac.phase = "READY";
    log(state, "info", tx("sim.ready", { cs: ac.callsign }), [ac.id]);
  }
}
