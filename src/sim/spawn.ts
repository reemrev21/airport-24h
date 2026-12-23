/** Turns scheduled flights into aircraft: inbound on the approach, or already parked at a gate. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { APPROACH, ARRIVAL_SPAWN_DISTANCE, RUNWAY } from "./airport";
import { AIRCRAFT_TYPES } from "./constants";
import { turnaroundOf } from "./gates";
import type { ScheduledFlight } from "./schedule";
import { log, runwayOps, type SimState, worldX } from "./state";

export function spawnDue(state: SimState): void {
  while (state.scheduleIndex < state.schedule.length && state.schedule[state.scheduleIndex]!.spawnTime <= state.time) {
    spawn(state, state.schedule[state.scheduleIndex]!);
    state.scheduleIndex++;
  }
}

function spawn(state: SimState, f: ScheduledFlight): Aircraft {
  const perf = AIRCRAFT_TYPES[f.type];
  const ac: Aircraft = {
    id: f.id,
    callsign: f.arrivalCallsign,
    perf,
    flight: {
      arrivalCallsign: f.arrivalCallsign,
      departureCallsign: f.departureCallsign,
      airline: f.airline.name,
      origin: f.origin,
      destination: f.destination,
      sta: f.sta,
      std: f.std,
      ata: null,
      offBlock: null,
      atd: null,
    },
    phase: "APPROACH",
    x: 0,
    y: 0,
    alt: 0,
    heading: 0,
    pitch: 0,
    speed: 0,
    verticalSpeed: 0,
    onGround: false,
    gate: null,
    clearedToLand: false,
    clearedTakeoff: false,
    holdPosition: false,
    trafficHold: false,
    route: [],
    waypoints: [],
    holdAlt: null,
    final: null,
    exitNode: null,
    exitSpeed: 0,
    turnaroundElapsed: 0,
    turnaroundTotal: turnaroundOf(state, perf),
    maintenanceDone: false,
    shortFinalWarned: false,
    finalRiskChecked: false,
    emergency: null,
    crashTimer: 0,
    departureFix: {
      // Beyond the handoff radius, so a departure is handed off before it reaches the fix.
      x: RUNWAY.endX + 12000,
      y: state.rng.range(-5000, 5000),
    },
    climbDir: 1,
    deiceTime: 0,
    birdStrike: null,
  };

  if (f.startGate) {
    const gate = state.layout.gates[f.startGate];
    ac.phase = "TURNAROUND";
    ac.callsign = f.departureCallsign;
    ac.x = gate.x;
    ac.y = gate.y;
    ac.heading = Math.PI / 2;
    ac.onGround = true;
    ac.gate = f.startGate;
    ac.turnaroundElapsed = (f.startProgress ?? 0) * ac.turnaroundTotal;
    state.gateOwner.set(f.startGate, ac.id);
  } else {
    // From beyond the approach end and north of it, clear of the hold.
    const theta = state.rng.range(0.05, 1.1);
    const ifX = worldX(state, APPROACH.ifX);
    ac.x = ifX - runwayOps(state).dir * Math.cos(theta) * ARRIVAL_SPAWN_DISTANCE;
    ac.y = Math.sin(theta) * ARRIVAL_SPAWN_DISTANCE;
    ac.alt = 1500;
    ac.speed = perf.vApproach + 15;
    ac.heading = Math.atan2(-ac.y, ifX - ac.x);
    log(state, "info", tx("sim.entered", { cs: ac.callsign, type: perf.code, origin: f.origin }), [ac.id]);
  }
  state.aircraft.set(ac.id, ac);
  return ac;
}

/** Puts flights back into spawn order after one was added or moved. */
export function resortSchedule(state: SimState): void {
  const rest = state.schedule.splice(state.scheduleIndex);
  rest.sort((a, b) => a.spawnTime - b.spawnTime);
  state.schedule.push(...rest);
}
