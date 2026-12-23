/** Read-only copy of the state for the renderer and the UI. */
import type { Aircraft } from "./aircraft";
import { availableCommands } from "./commands";
import { CLOCK_FACTOR } from "./constants";
import { triggerable } from "./events";
import { sessionStatus } from "./modes";
import { clamp } from "./motion";
import { evaluation } from "./session";
import { listAircraft, runwayOccupants, type SimState, taxiGraph } from "./state";
import type { AircraftSnapshot, SimSnapshot, TurnaroundTask } from "./types";

const TURNAROUND_PLAN: ReadonlyArray<{ key: TurnaroundTask["key"]; from: number; to: number }> = [
  { key: "DEBOARD", from: 0, to: 0.25 },
  { key: "BAGGAGE", from: 0.05, to: 0.5 },
  { key: "FUEL", from: 0.15, to: 0.55 },
  { key: "CLEAN", from: 0.28, to: 0.62 },
  { key: "BOARD", from: 0.62, to: 1 },
];

export function takeSnapshot(state: SimState, autopilotOn: boolean, sinceEventId: number): SimSnapshot {
  const occupants = runwayOccupants(state).map((a) => a.id);
  return {
    time: state.time,
    clockMinutes: state.clockStart + (state.time * CLOCK_FACTOR) / 60,
    clockStart: state.clockStart,
    session: sessionStatus(state.rules, autopilotOn, state.evaluated, state.stats, evaluation(state)),
    triggerable: triggerable(state),
    timeScale: state.timeScale,
    paused: state.paused,
    aircraft: listAircraft(state).map((ac) => aircraftSnapshot(state, ac)),
    gates: state.layout.gateIds.map((id) => {
      const owner = state.gateOwner.get(id) ?? null;
      const ownerAc = owner ? state.aircraft.get(owner) : undefined;
      const atGate = ownerAc && ["TURNAROUND", "READY", "PUSHBACK"].includes(ownerAc.phase);
      return {
        id,
        occupiedBy: atGate ? owner : null,
        reservedBy: atGate ? null : owner,
        outOfServiceUntil: state.gateOutOfService.get(id) ?? null,
      };
    }),
    runwayOccupiedBy: occupants,
    runwayClosure: state.runwayClosure ? { ...state.runwayClosure } : null,
    runway: state.runway,
    runwayChange: state.runwayChange?.to ?? null,
    runwaySnow: state.runwaySnow,
    weather: { ...state.weather },
    facilities: [...state.facilities],
    stats: { ...state.stats },
    events: state.events.filter((e) => e.id > sinceEventId),
    upcoming: state.schedule
      .slice(state.scheduleIndex, state.scheduleIndex + 6)
      .filter((f) => f.sta !== null)
      .map((f) => ({
        callsign: f.arrivalCallsign,
        type: f.type,
        kind: "ARR" as const,
        scheduled: f.sta!,
        origin: f.origin,
      })),
  };
}

function aircraftSnapshot(state: SimState, ac: Aircraft): AircraftSnapshot {
  const route: Array<[number, number]> = [];
  if (ac.route.length > 0) {
    route.push([ac.x, ac.y]);
    for (const id of ac.route) {
      const n = taxiGraph(state).node(id);
      route.push([n.x, n.y]);
    }
  }
  let turnaround: TurnaroundTask[] | null = null;
  if (ac.phase === "TURNAROUND" || ac.phase === "READY") {
    // Base services fill the time before de-icing, which comes last.
    const base = ac.turnaroundTotal - ac.deiceTime;
    const f = ac.turnaroundElapsed / base;
    turnaround = TURNAROUND_PLAN.map((t) => ({
      key: t.key,
      progress: clamp((f - t.from) / (t.to - t.from), 0, 1),
    }));
    if (ac.deiceTime > 0) {
      turnaround.push({
        key: "DEICE",
        progress: clamp((ac.turnaroundElapsed - base) / ac.deiceTime, 0, 1),
      });
    }
  }
  return {
    id: ac.id,
    callsign: ac.callsign,
    type: ac.perf.code,
    phase: ac.phase,
    x: ac.x,
    y: ac.y,
    alt: ac.alt,
    heading: ac.heading,
    pitch: ac.pitch,
    speed: ac.speed,
    verticalSpeed: ac.verticalSpeed,
    onGround: ac.onGround,
    gate: ac.gate,
    clearedToLand: ac.clearedToLand,
    holdPosition: ac.holdPosition,
    trafficHold: ac.trafficHold,
    turnaround,
    flight: { ...ac.flight },
    available: availableCommands(state, ac),
    route,
    emergency: ac.emergency ? { ...ac.emergency } : null,
  };
}
