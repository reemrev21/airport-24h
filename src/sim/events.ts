/** What the day throws at the controller: weather changes, scripted events and random operational events. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { simClock } from "./clock";
import { ENGINE_FAILURE_WINDOW, EVENT_INTERVAL, FUEL_EMERGENCY_WINDOW } from "./constants";
import { freeGates } from "./gates";
import { closeRunway, runwayInspectionPossible } from "./runway";
import { APPROACH_DURATION, makeFlight, type ScheduledFlight } from "./schedule";
import { resortSchedule } from "./spawn";
import { emergencyActive, listAircraft, log, type SimState } from "./state";
import type { RandomEventKind, WeatherKind } from "./types";
import {
  makeWeather,
  nextWeatherKind,
  STRONG_WIND,
  weatherDuration,
  weatherNotice,
  windLabel,
} from "./weather";

/** Sim seconds a scripted event keeps being retried before it is dropped. */
const SCRIPT_PATIENCE = 180;

// ── Weather ───────────────────────────────────────────────────────────────────

/** Forces a weather condition now (tests, scenarios). */
export function setWeather(state: SimState, kind: WeatherKind): void {
  state.weather = makeWeather(state.eventRng, kind);
  log(state, kind === "CLEAR" || kind === "CLOUDY" ? "info" : "warn", weatherNotice(state.weather), []);
  if (state.weatherChanges) state.nextWeatherAt = state.time + weatherDuration(state.eventRng, kind);
}

export function updateWeather(state: SimState): void {
  if (state.time >= state.nextWeatherAt) setWeather(state, nextWeatherKind(state.eventRng, state.weather.kind));
}

// ── Timing ────────────────────────────────────────────────────────────────────

/** Fires scripted events that are due; one that cannot happen yet is retried. */
export function runScript(state: SimState): void {
  if (state.time < state.scriptRetryAt) return;
  while (state.script.length > 0 && state.script[0]!.at <= state.time) {
    const e = state.script[0]!;
    if (e.weather) {
      setWeather(state, e.weather);
      delete e.weather;
    }
    const done = !e.event || triggerEvent(state, e.event);
    if (!done && state.time - e.at < SCRIPT_PATIENCE) {
      state.scriptRetryAt = state.time + 5;
      return;
    }
    state.script.shift();
  }
}

/** Fires a random event when the next one is due. */
export function rollRandomEvent(state: SimState): void {
  if (state.time >= state.nextEventAt) {
    const options = eventCandidates(state);
    if (options.length > 0) triggerEvent(state, state.eventRng.weighted(options));
    state.nextEventAt = state.time + state.eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]);
  }
}

// ── What can happen now ───────────────────────────────────────────────────────

function eventCandidates(state: SimState): Array<readonly [RandomEventKind, number]> {
  const out: Array<readonly [RandomEventKind, number]> = [];
  const emergencyPool = emergencyCandidates(state).length > 0;
  if (emergencyPool) out.push(["FUEL_EMERGENCY", 1.5], ["ENGINE_FAILURE", 1]);
  if (freeGates(state).length > 0 && state.gateOutOfService.size === 0) out.push(["GATE_FAILURE", 1.5]);
  if (maintenanceCandidates(state).length > 0) out.push(["MAINTENANCE", 2]);
  if (runwayInspectionPossible(state)) out.push(["RUNWAY_INSPECTION", 1]);
  if (birdStrikeCandidates(state).length > 0) out.push(["BIRD_STRIKE", 1]);
  if (strongWindPossible(state)) out.push(["STRONG_WIND", 0.8]);
  if (originDelayCandidates(state).length > 0) out.push(["ORIGIN_DELAY", 1]);
  if (diversionPossible(state)) out.push(["DIVERSION", 0.7]);
  return out;
}

/** The events triggerEvent would fire right now (the sandbox greys out the rest). */
export function triggerable(state: SimState): RandomEventKind[] {
  const emergency = emergencyCandidates(state).length > 0;
  const can: Record<RandomEventKind, boolean> = {
    FUEL_EMERGENCY: emergency,
    ENGINE_FAILURE: emergency,
    GATE_FAILURE: freeGates(state).length > 0,
    MAINTENANCE: maintenanceCandidates(state).length > 0,
    RUNWAY_INSPECTION: runwayInspectionPossible(state),
    BIRD_STRIKE: birdStrikeCandidates(state).length > 0,
    STRONG_WIND: strongWindPossible(state),
    ORIGIN_DELAY: originDelayCandidates(state).length > 0,
    DIVERSION: diversionPossible(state),
  };
  return (Object.keys(can) as RandomEventKind[]).filter((k) => can[k]);
}

function emergencyCandidates(state: SimState): Aircraft[] {
  if (emergencyActive(state)) return [];
  return listAircraft(state).filter((a) => (a.phase === "APPROACH" || a.phase === "HOLDING") && !a.emergency);
}

function maintenanceCandidates(state: SimState): Aircraft[] {
  return listAircraft(state).filter(
    (a) => a.phase === "TURNAROUND" && !a.maintenanceDone && a.turnaroundElapsed < a.turnaroundTotal * 0.7,
  );
}

/** An arrival low on final with nothing else unusual going on. */
function birdStrikeCandidates(state: SimState): Aircraft[] {
  if (state.runwayClosure || listAircraft(state).some((a) => a.birdStrike)) return [];
  return listAircraft(state).filter((a) => a.phase === "FINAL" && !a.emergency && a.alt < 250);
}

function strongWindPossible(state: SimState): boolean {
  return (
    state.runway === "09" &&
    !state.runwayChange &&
    (state.weather.kind === "CLEAR" || state.weather.kind === "CLOUDY") &&
    listAircraft(state).some((a) => !a.onGround)
  );
}

function originDelayCandidates(state: SimState): ScheduledFlight[] {
  return state.schedule
    .slice(state.scheduleIndex)
    .filter((f) => f.sta !== null && f.spawnTime - state.time > 20 && f.spawnTime - state.time < 600);
}

function diversionPossible(state: SimState): boolean {
  return state.diversionSeq < 6 && state.time > 120 && listAircraft(state).filter((a) => !a.onGround).length < 5;
}

// ── Firing ────────────────────────────────────────────────────────────────────

/** Fires one operational event now. Returns false when nothing qualifies. */
export function triggerEvent(state: SimState, kind: RandomEventKind): boolean {
  switch (kind) {
    case "FUEL_EMERGENCY":
    case "ENGINE_FAILURE": {
      const pool = emergencyCandidates(state);
      if (pool.length === 0) return false;
      const ac = state.eventRng.pick(pool);
      const fuel = kind === "FUEL_EMERGENCY";
      ac.emergency = {
        kind: fuel ? "FUEL" : "ENGINE",
        declaredAt: state.time,
        deadline: state.time + (fuel ? FUEL_EMERGENCY_WINDOW : ENGINE_FAILURE_WINDOW),
        overdue: false,
        inspectUntil: null,
      };
      log(
        state,
        "alert",
        tx(fuel ? "sim.mayday.FUEL" : "sim.mayday.ENGINE", { cs: ac.callsign, until: simClock(ac.emergency.deadline) }),
        [ac.id],
      );
      return true;
    }
    case "GATE_FAILURE": {
      const pool = freeGates(state);
      if (pool.length === 0) return false;
      const gate = state.eventRng.pick(pool);
      const until = state.time + state.eventRng.range(150, 260);
      state.gateOutOfService.set(gate, until);
      log(state, "warn", tx("sim.gateFailure", { gate, until: simClock(until) }), []);
      return true;
    }
    case "MAINTENANCE": {
      const pool = maintenanceCandidates(state);
      if (pool.length === 0) return false;
      const ac = state.eventRng.pick(pool);
      const extra = Math.round(state.eventRng.range(40, 90));
      const before = ac.flight.std;
      ac.maintenanceDone = true;
      ac.turnaroundTotal += extra;
      ac.flight.std += extra;
      log(
        state,
        "warn",
        tx("sim.maintenance", { cs: ac.callsign, from: simClock(before), to: simClock(ac.flight.std) }),
        [ac.id],
      );
      return true;
    }
    case "RUNWAY_INSPECTION": {
      if (!runwayInspectionPossible(state)) return false;
      const reason = tx(state.eventRng.next() < 0.5 ? "sim.reason.birds" : "sim.reason.fod");
      closeRunway(state, "INSPECTION", reason, state.time + state.eventRng.range(60, 100));
      return true;
    }
    case "BIRD_STRIKE": {
      const pool = birdStrikeCandidates(state);
      if (pool.length === 0) return false;
      const ac = state.eventRng.pick(pool);
      ac.birdStrike = "RUNWAY";
      log(
        state,
        "alert",
        tx("sim.birdStrike", { cs: ac.callsign }),
        [ac.id],
      );
      return true;
    }
    case "STRONG_WIND": {
      if (!strongWindPossible(state)) return false;
      state.weather = {
        ...state.weather,
        windFrom: Math.round(state.eventRng.range(250, 290) / 10) * 10,
        windSpeed: Math.round(state.eventRng.range(STRONG_WIND, 34)),
      };
      if (state.weatherChanges) state.nextWeatherAt = Math.max(state.nextWeatherAt, state.time + 240);
      log(state, "warn", tx("sim.strongWind", { wind: windLabel(state.weather) }), []);
      return true;
    }
    case "ORIGIN_DELAY": {
      const pool = originDelayCandidates(state);
      if (pool.length === 0) return false;
      const f = state.eventRng.pick(pool);
      const extra = Math.round(state.eventRng.range(60, 180));
      const before = f.sta!;
      f.sta = before + extra;
      f.std += extra;
      f.spawnTime += extra;
      resortSchedule(state);
      log(
        state,
        "info",
        tx("sim.originDelay", { cs: f.arrivalCallsign, origin: f.origin, from: simClock(before), to: simClock(f.sta) }),
        [],
      );
      return true;
    }
    case "DIVERSION": {
      if (!diversionPossible(state)) return false;
      const count = state.eventRng.int(2, 3);
      const names: string[] = [];
      const used = new Set(state.schedule.flatMap((f) => [f.arrivalCallsign, f.departureCallsign]));
      for (let i = 0; i < count; i++) {
        const spawnTime = state.time + 15 + i * state.eventRng.range(35, 60);
        const f = makeFlight(state.eventRng, used, 900 + ++state.diversionSeq, spawnTime + APPROACH_DURATION);
        state.schedule.push(f);
        names.push(f.arrivalCallsign);
      }
      resortSchedule(state);
      log(state, "warn", tx("sim.diversions", { n: count, names: names.join(", ") }), []);
      return true;
    }
  }
}
