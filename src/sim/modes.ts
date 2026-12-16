/**
 * Game modes (design doc §08). Each mode is a way of setting up the same
 * simulation plus a set of rules that judge how the session is going:
 *
 *   endless   traffic keeps building; the run ends after STRIKES incidents
 *   scenario  a fixed situation with goals to meet before the clock runs out
 *   sandbox   the player picks the hour, weather, traffic and events
 *   observe   the automatic controller runs the field; the player watches
 *   career    one shift a day; the grade pays for facilities (see career.ts)
 *   tutorial  one arrival and one departure, walked through step by step
 */
import { type Text, tx, type Words } from "@/i18n/text";
import type { ShiftPlan } from "./career";
import { CLOCK_FACTOR } from "./constants";
import type { RandomEventKind, SimulationOptions } from "./engine";
import { AIRLINES, APPROACH_DURATION, GROUND_ALLOWANCE, type ScheduledFlight, endlessRate, fleetFor, generateSchedule } from "./schedule";
import type {
  Evaluation,
  FacilityId,
  ModeId,
  SessionGoal,
  SessionResult,
  SessionStatus,
  Stats,
  WeatherKind,
} from "./types";

/** Sim seconds in one game minute. */
const GAME_MINUTE = 60 / CLOCK_FACTOR;

export type ScenarioId = "snow" | "mayday" | "fog" | "wind" | "storm" | "birds" | "divert";

export interface SandboxSettings {
  /** Clock hour the day starts at, 0–23. */
  startHour: number;
  weather: WeatherKind;
  /** Let the weather change by itself. */
  weatherChanges: boolean;
  /** Random operational events (emergencies, closures, failures…). */
  events: boolean;
  /** Traffic multiplier on the daily curve. */
  density: number;
  /** Start with the automatic controller on. */
  autopilot: boolean;
}

export const DEFAULT_SANDBOX: SandboxSettings = {
  startHour: 6,
  weather: "CLEAR",
  weatherChanges: true,
  events: true,
  density: 1,
  autopilot: false,
};

export type GameSetup =
  | { mode: "endless"; seed: number }
  | { mode: "scenario"; seed: number; scenario: ScenarioId }
  | { mode: "sandbox"; seed: number; sandbox: SandboxSettings }
  | { mode: "observe"; seed: number; startHour: number }
  | { mode: "career"; seed: number; plan: ShiftPlan; facilities: FacilityId[] }
  | { mode: "tutorial"; seed: number };

/** A scripted event: fired at `at` (sim seconds), retried until it can happen. */
export interface ScriptedEvent {
  at: number;
  event?: RandomEventKind;
  weather?: WeatherKind;
}

type Goal =
  | { kind: "movements"; min: number }
  | { kind: "maxIncidents"; max: number }
  | { kind: "onTime"; min: number }
  | { kind: "emergencies"; min: number };

/** Words on screen: `mode.scenario.<id>.title`, `.brief` (one line on the card), `.detail` (what happens). */
export interface ScenarioDef {
  id: ScenarioId;
  startHour: number;
  weather: WeatherKind;
  density: number;
  /** Game minutes. */
  duration: number;
  script: ScriptedEvent[];
  goals: Goal[];
}

export const SCENARIOS: readonly ScenarioDef[] = [
  {
    id: "snow",
    startHour: 5,
    weather: "SNOW",
    density: 1.3,
    duration: 150,
    script: [],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "mayday",
    startHour: 13,
    weather: "CLEAR",
    density: 1.2,
    duration: 120,
    script: [
      { at: 40, event: "FUEL_EMERGENCY" },
      { at: 330, event: "ENGINE_FAILURE" },
    ],
    goals: [
      { kind: "emergencies", min: 2 },
      { kind: "movements", min: 6 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "fog",
    startHour: 17,
    weather: "FOG",
    density: 1.2,
    duration: 120,
    script: [],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "onTime", min: 0.7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "wind",
    startHour: 9,
    weather: "CLOUDY",
    density: 1.2,
    duration: 180,
    script: [
      { at: 200, event: "STRONG_WIND" },
      { at: 560, event: "RUNWAY_INSPECTION" },
    ],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "storm",
    startHour: 15,
    weather: "CLOUDY",
    density: 1.2,
    duration: 150,
    script: [
      { at: 120, weather: "STORM" },
      { at: 600, weather: "RAIN" },
    ],
    goals: [
      { kind: "movements", min: 8 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "birds",
    startHour: 7,
    weather: "CLEAR",
    density: 1.3,
    duration: 150,
    script: [
      { at: 90, event: "BIRD_STRIKE" },
      { at: 300, event: "GATE_FAILURE" },
      { at: 480, event: "BIRD_STRIKE" },
    ],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "onTime", min: 0.5 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "divert",
    startHour: 21,
    weather: "RAIN",
    density: 1,
    duration: 150,
    script: [
      { at: 150, event: "DIVERSION" },
      { at: 260, event: "GATE_FAILURE" },
      { at: 450, event: "DIVERSION" },
    ],
    goals: [
      { kind: "movements", min: 9 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
];

/** A mode's name (`mode.title.<mode>`). */
export function modeTitle(mode: ModeId): Text {
  return tx(`mode.title.${mode}`);
}

/** A scenario's name (`mode.scenario.<id>.title`). */
export function scenarioTitle(id: ScenarioId): Text {
  return tx(`mode.scenario.${id}.title`);
}

/** Incidents that end an endless run. */
export const STRIKES = 3;

export function scenarioById(id: ScenarioId): ScenarioDef {
  return SCENARIOS.find((s) => s.id === id)!;
}

export function incidents(st: Stats): number {
  return st.collisions + st.runwayIncursions + st.separationLosses + st.emergencyFailures;
}

/** Judges a session from the running stats. */
export interface SessionRules {
  mode: ModeId;
  title: Words;
  endsAt: number | null;
  strikesMax: number | null;
  evaluate(stats: Stats, time: number): { goals: SessionGoal[]; result: SessionResult | null };
}

export interface Session {
  /** Includes the rules. */
  options: SimulationOptions;
  rules: SessionRules;
}

/** Simulation options for a setup, rules included. */
export function sessionOptions(setup: GameSetup): SimulationOptions {
  const { options, rules } = buildSession(setup);
  return { ...options, rules };
}

/** Turns a setup chosen on the menu into simulation options and rules. */
export function buildSession(setup: GameSetup): Session {
  const seed = setup.seed;
  switch (setup.mode) {
    case "endless":
      return {
        options: {
          seed,
          startHour: 6,
          schedule: generateSchedule(seed, 6, { hours: 96, rate: endlessRate }),
          randomEvents: true,
          weatherChanges: true,
        },
        rules: endlessRules(),
      };
    case "scenario": {
      const sc = scenarioById(setup.scenario);
      return {
        options: {
          seed,
          startHour: sc.startHour,
          schedule: generateSchedule(seed, sc.startHour, { density: sc.density }),
          weather: sc.weather,
          randomEvents: false,
          weatherChanges: false,
          script: sc.script,
        },
        rules: scenarioRules(sc),
      };
    }
    case "sandbox": {
      const sb = setup.sandbox;
      return {
        options: {
          seed,
          startHour: sb.startHour,
          schedule: generateSchedule(seed, sb.startHour, { density: sb.density, hours: 72 }),
          weather: sb.weather,
          randomEvents: sb.events,
          weatherChanges: sb.weatherChanges,
          autopilot: sb.autopilot,
        },
        rules: openRules("sandbox"),
      };
    }
    case "career": {
      const { plan, facilities } = setup;
      const heavyGate = facilities.includes("HEAVY_GATE");
      return {
        options: {
          // The plan fixes the day's traffic; the setup's seed only varies a restart.
          seed: setup.seed,
          startHour: plan.startHour,
          schedule: generateSchedule(plan.seed, plan.startHour, {
            density: plan.density,
            hours: Math.ceil(plan.minutes / 60) + 2,
            fleet: fleetFor({ growth: plan.growth, heavyGate }),
          }),
          weather: plan.weather,
          randomEvents: plan.events,
          weatherChanges: plan.events,
          facilities,
        },
        rules: careerRules(plan),
      };
    }
    case "tutorial":
      return {
        options: {
          seed,
          startHour: 10,
          schedule: tutorialSchedule(),
          weather: "CLEAR",
          randomEvents: false,
          weatherChanges: false,
        },
        rules: tutorialRules(),
      };
    case "observe":
      return {
        options: {
          seed,
          startHour: setup.startHour,
          schedule: generateSchedule(seed, setup.startHour, { hours: 72 }),
          randomEvents: true,
          weatherChanges: true,
          autopilot: true,
        },
        rules: openRules("observe"),
      };
  }
}

/** The tutorial's arrival: it enters the approach as the session starts. */
export const TUTORIAL_ARRIVAL = "T1";
/** The tutorial's departure: parked at G1, its turnaround just begun. */
export const TUTORIAL_DEPARTURE = "T2";

/** Two flights and nothing else, so the tutorial can't be crowded out. */
export function tutorialSchedule(): ScheduledFlight[] {
  const airline = AIRLINES.find((a) => a.code === "PGN") ?? AIRLINES[0]!;
  const sta = APPROACH_DURATION + 6;
  return [
    {
      id: TUTORIAL_DEPARTURE,
      type: "B737",
      airline,
      arrivalCallsign: `${airline.code}101`,
      departureCallsign: `${airline.code}102`,
      origin: "CJU",
      destination: "NRT",
      sta: null,
      // Turnaround (110 s) and the arrival's handling fit well before this.
      std: 480,
      spawnTime: 0,
      startGate: "G1",
      startProgress: 0,
    },
    {
      id: TUTORIAL_ARRIVAL,
      type: "A320",
      airline,
      arrivalCallsign: `${airline.code}215`,
      departureCallsign: `${airline.code}216`,
      origin: "KIX",
      destination: "FUK",
      sta,
      std: sta + 110 + GROUND_ALLOWANCE + 60,
      spawnTime: sta - APPROACH_DURATION,
    },
  ];
}

function tutorialRules(): SessionRules {
  return {
    mode: "tutorial",
    title: modeTitle("tutorial"),
    endsAt: null,
    strikesMax: null,
    evaluate(st) {
      if (st.collisions > 0) {
        return {
          goals: [],
          result: { outcome: "lost", title: tx("mode.result.tutorialStopped"), reason: tx("mode.result.tutorialCrash") },
        };
      }
      if (st.arrivals >= 1 && st.departures >= 1) {
        return {
          goals: [],
          result: {
            outcome: "won",
            title: tx("mode.result.tutorialDone"),
            reason: tx("mode.result.tutorialDoneReason"),
          },
        };
      }
      return { goals: [], result: null };
    },
  };
}

function openRules(mode: ModeId): SessionRules {
  return {
    mode,
    title: modeTitle(mode),
    endsAt: null,
    strikesMax: null,
    evaluate: () => ({ goals: [], result: null }),
  };
}

function hm(simSeconds: number): Text {
  const m = Math.floor(simSeconds / GAME_MINUTE);
  return tx("mode.hm", { h: Math.floor(m / 60), m: String(m % 60).padStart(2, "0") });
}

function endlessRules(): SessionRules {
  return {
    mode: "endless",
    title: modeTitle("endless"),
    endsAt: null,
    strikesMax: STRIKES,
    evaluate(st, time) {
      const goals: SessionGoal[] = [
        { id: "time", label: tx("mode.goal.time"), value: hm(time), target: "", state: "open" },
        { id: "movements", label: tx("mode.goal.movements"), value: String(st.completedMovements), target: "", state: "open" },
      ];
      const n = incidents(st);
      if (st.collisions > 0 || n >= STRIKES) {
        return {
          goals,
          result: {
            outcome: "over",
            title: tx("mode.result.endlessOver"),
            reason:
              st.collisions > 0
                ? tx("mode.result.endlessCrash", { time: hm(time), n: st.completedMovements })
                : tx("mode.result.endlessStrikes", { strikes: STRIKES, time: hm(time), n: st.completedMovements }),
          },
        };
      }
      return { goals, result: null };
    },
  };
}

function goalStatus(g: Goal, st: Stats, finished: boolean): SessionGoal {
  switch (g.kind) {
    case "movements": {
      const met = st.completedMovements >= g.min;
      return {
        id: "movements",
        label: tx("mode.goal.movements"),
        value: String(st.completedMovements),
        target: tx("mode.goal.atLeastFlights", { n: g.min }),
        state: met ? "met" : finished ? "failed" : "open",
      };
    }
    case "maxIncidents": {
      const n = incidents(st);
      return {
        id: "incidents",
        label: tx("mode.goal.incidents"),
        value: tx("mode.goal.times", { n }),
        target: g.max === 0 ? tx("mode.goal.none") : tx("mode.goal.atMostTimes", { n: g.max }),
        state: n > g.max ? "failed" : finished ? "met" : "open",
      };
    }
    case "onTime": {
      const done = st.completedMovements;
      const rate = done > 0 ? st.onTimeMovements / done : null;
      const met = rate !== null && rate >= g.min;
      return {
        id: "onTime",
        label: tx("mode.goal.onTime"),
        value: rate === null ? "–" : `${Math.round(rate * 100)}%`,
        target: tx("mode.goal.atLeastPct", { pct: Math.round(g.min * 100) }),
        state: met ? (finished ? "met" : "open") : finished ? "failed" : "open",
      };
    }
    case "emergencies":
      return {
        id: "emergencies",
        label: tx("mode.goal.emergencies"),
        value: tx("mode.goal.aircraft", { n: st.emergencyLandings }),
        target: tx("mode.goal.emergencyTarget", { n: g.min }),
        state: st.emergencyFailures > 0 ? "failed" : st.emergencyLandings >= g.min ? "met" : finished ? "failed" : "open",
      };
  }
}

function scenarioRules(sc: ScenarioDef): SessionRules {
  const endsAt = sc.duration * GAME_MINUTE;
  return {
    mode: "scenario",
    title: scenarioTitle(sc.id),
    endsAt,
    strikesMax: null,
    evaluate(st, time) {
      const finished = time >= endsAt;
      const goals = sc.goals.map((g) => goalStatus(g, st, finished));
      if (st.collisions > 0) {
        return { goals, result: { outcome: "lost", title: tx("mode.result.scenarioFailed"), reason: tx("mode.result.collision") } };
      }
      const failed = goals.find((g) => g.state === "failed");
      if (failed && !finished) {
        return {
          goals,
          result: {
            outcome: "lost",
            title: tx("mode.result.scenarioFailed"),
            reason: tx("mode.result.goalFailed", { label: failed.label, value: failed.value, target: failed.target }),
          },
        };
      }
      if (!finished) return { goals, result: null };
      if (failed) {
        const missed = goals
          .filter((g) => g.state === "failed")
          .map((g): Text => tx("mode.result.missedGoal", { label: g.label, value: g.value, target: g.target }))
          .reduce((list, item) => tx("mode.list", { a: list, b: item }));
        return { goals, result: { outcome: "lost", title: tx("mode.result.scenarioFailed"), reason: tx("mode.result.timeUp", { missed }) } };
      }
      return {
        goals,
        result: { outcome: "won", title: tx("mode.result.scenarioWon"), reason: tx("mode.result.allGoals", { title: scenarioTitle(sc.id) }) },
      };
    },
  };
}

function careerRules(plan: ShiftPlan): SessionRules {
  const endsAt = plan.minutes * GAME_MINUTE;
  return {
    mode: "career",
    title: tx("mode.career.shiftTitle", { day: plan.day }),
    endsAt,
    strikesMax: null,
    evaluate(st, time) {
      const done = st.completedMovements;
      const n = incidents(st);
      const goals: SessionGoal[] = [
        { id: "movements", label: tx("mode.goal.movements"), value: tx("mode.goal.flights", { n: done }), target: "", state: "open" },
        {
          id: "onTime",
          label: tx("mode.goal.onTime"),
          value: done > 0 ? `${Math.round((st.onTimeMovements / done) * 100)}%` : "–",
          target: "",
          state: "open",
        },
        { id: "incidents", label: tx("mode.goal.incidents"), value: tx("mode.goal.times", { n }), target: "", state: n > 0 ? "failed" : "open" },
      ];
      if (st.collisions > 0) {
        return {
          goals,
          result: { outcome: "lost", title: tx("mode.career.shiftStopped"), reason: tx("mode.career.shiftCrash") },
        };
      }
      if (time < endsAt) return { goals, result: null };
      return {
        goals,
        result: {
          outcome: "over",
          title: tx("mode.career.shiftOver"),
          reason: tx("mode.career.shiftOverReason", { day: plan.day, n: done }),
        },
      };
    },
  };
}

/** The session status the snapshot carries. */
export function sessionStatus(
  rules: SessionRules,
  autopilot: boolean,
  evaluated: { goals: SessionGoal[]; result: SessionResult | null },
  stats: Stats,
  evaluation: Evaluation | null = null,
): SessionStatus {
  return {
    mode: rules.mode,
    title: rules.title,
    autopilot,
    endsAt: rules.endsAt,
    goals: evaluated.goals,
    strikes: rules.strikesMax === null ? null : { used: Math.min(incidents(stats), rules.strikesMax), max: rules.strikesMax },
    result: evaluated.result,
    evaluation,
  };
}
