/**
 * The simulation's shared state, how it starts out, and the small lookups and
 * the event log that every part of the engine uses.
 */
import { type Text, tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { type AirportLayout, airportLayout, isOnRunway, RUNWAY, type RunwayOps, RUNWAYS } from "./airport";
import { setClockStart } from "./clock";
import { EVENT_INTERVAL, START_CLOCK_MINUTES } from "./constants";
import type { TaxiGraph } from "./graph";
import { Rng } from "./rng";
import { generateSchedule, type ScheduledFlight } from "./schedule";
import type {
  Evaluation,
  EventLevel,
  FacilityId,
  GateId,
  RunwayClosure,
  RunwayId,
  ScriptedEvent,
  SessionRules,
  SimEvent,
  Stats,
  Weather,
  WeatherKind,
} from "./types";
import { makeWeather, weatherDuration } from "./weather";

export interface SimulationOptions {
  seed?: number;
  schedule?: ScheduledFlight[];
  /** Random operational events. Off by default (tests). */
  randomEvents?: boolean;
  /** Weather changes by itself. Defaults to `randomEvents`. */
  weatherChanges?: boolean;
  weather?: WeatherKind;
  /** Clock hour at sim time 0. */
  startHour?: number;
  /** Automatic controller issues the clearances. */
  autopilot?: boolean;
  /** Events fired at set times (scenarios). */
  script?: ScriptedEvent[];
  /** Game mode rules; none means an open-ended session. */
  rules?: SessionRules;
  /** Airport facilities (career mode); the opening field by default. */
  facilities?: FacilityId[];
}

/**
 * Everything that changes while the simulation runs. The engine owns one of
 * these and hands it to each step of the tick; the modules keep no state of
 * their own.
 */
export interface SimState {
  // Clock
  time: number;
  timeScale: number;
  paused: boolean;
  /** Game clock at sim time 0, minutes. */
  readonly clockStart: number;

  // Airport
  /** Gates and taxi graphs of this airport. */
  readonly layout: AirportLayout;
  readonly facilities: ReadonlySet<FacilityId>;
  /** Aircraft id holding each gate, from assignment until it is pushed back. */
  readonly gateOwner: Map<GateId, string | null>;
  /** Broken gates and the sim time each is back. */
  readonly gateOutOfService: Map<GateId, number>;

  // Runway
  runway: RunwayId;
  /** Announced change of direction, waiting for the field to clear. */
  runwayChange: { to: RunwayId; since: number } | null;
  runwayClosure: RunwayClosure | null;
  /** Snow cover on the runway, 0..1. */
  runwaySnow: number;
  snowClearRate: number;

  // Traffic
  readonly aircraft: Map<string, Aircraft>;
  readonly schedule: ScheduledFlight[];
  /** Next flight in `schedule` to spawn. */
  scheduleIndex: number;
  diversionSeq: number;
  /** Pairs already reported as too close, until they are well apart again. */
  readonly separationPairs: Set<string>;

  // Randomness
  readonly rng: Rng;
  /** Separate stream so events never disturb the flight schedule's randomness. */
  readonly eventRng: Rng;

  // Weather and operational events
  weather: Weather;
  readonly weatherChanges: boolean;
  nextWeatherAt: number;
  nextEventAt: number;
  readonly script: ScriptedEvent[];
  scriptRetryAt: number;

  // Session
  readonly rules: SessionRules;
  evaluated: ReturnType<SessionRules["evaluate"]>;
  graded: Evaluation | null;
  readonly stats: Stats;

  // Event log
  events: SimEvent[];
  eventSeq: number;
}

const OPEN_SESSION: SessionRules = {
  mode: "sandbox",
  title: tx("mode.title.sandbox"),
  endsAt: null,
  strikesMax: null,
  evaluate: () => ({ goals: [], result: null }),
};

const MAX_EVENTS = 60;

/** The airport at sim time 0, before anything has spawned. */
export function createState(options: SimulationOptions): SimState {
  const seed = options.seed ?? 24;
  const startHour = options.startHour ?? START_CLOCK_MINUTES / 60;
  const clockStart = startHour * 60;
  setClockStart(clockStart);
  const facilities = new Set(options.facilities ?? []);
  const layout = airportLayout({
    extraGates: facilities.has("EXTRA_GATES"),
    heavyGate: facilities.has("HEAVY_GATE"),
  });
  const schedule = (options.schedule ?? generateSchedule(seed, startHour)).map((f) => ({ ...f }));
  const randomEvents = options.randomEvents ?? false;
  const weatherChanges = options.weatherChanges ?? randomEvents;
  const rules = options.rules ?? OPEN_SESSION;
  const stats: Stats = {
    arrivals: 0,
    departures: 0,
    onTimeMovements: 0,
    completedMovements: 0,
    totalDelay: 0,
    collisions: 0,
    runwayIncursions: 0,
    separationLosses: 0,
    emergencyFailures: 0,
    emergencyLandings: 0,
    score: 0,
  };

  // The order of these draws is part of what a seed means.
  const eventRng = new Rng(seed ^ 0x5bd1e995);
  const weather = makeWeather(eventRng, options.weather ?? "CLEAR");
  const nextWeatherAt = weatherChanges ? weatherDuration(eventRng, weather.kind) : Infinity;
  const nextEventAt = randomEvents ? eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]) : Infinity;

  return {
    time: 0,
    timeScale: 2,
    paused: false,
    clockStart,
    layout,
    facilities,
    gateOwner: new Map(layout.gateIds.map((g) => [g, null])),
    gateOutOfService: new Map(),
    runway: "09",
    runwayChange: null,
    runwayClosure: null,
    runwaySnow: 0,
    snowClearRate: 0,
    aircraft: new Map(),
    schedule,
    scheduleIndex: 0,
    diversionSeq: 0,
    separationPairs: new Set(),
    rng: new Rng(seed ^ 0x9e3779b9),
    eventRng,
    weather,
    weatherChanges,
    nextWeatherAt,
    nextEventAt,
    script: (options.script ?? []).map((e) => ({ ...e })).sort((a, b) => a.at - b.at),
    scriptRetryAt: 0,
    rules,
    evaluated: rules.evaluate(stats, 0),
    graded: null,
    stats,
    events: [],
    eventSeq: 0,
  };
}

// ── Event log ─────────────────────────────────────────────────────────────────

export function log(state: SimState, level: EventLevel, message: Text, aircraftIds: string[]): void {
  state.events.push({ id: ++state.eventSeq, time: state.time, level, message, aircraftIds });
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

// ── Runway in use ─────────────────────────────────────────────────────────────

/** Operations data of the runway in use. */
export function runwayOps(state: SimState): RunwayOps {
  return RUNWAYS[state.runway];
}

/** Taxi graph for the runway in use. */
export function taxiGraph(state: SimState): TaxiGraph {
  return state.layout.graphs[state.runway];
}

/** Where an arrival without a gate waits, for the runway in use. */
export function waitNode(state: SimState): string {
  return state.layout.wait[state.runway];
}

/** World x → position along the runway in use (09 frame). */
export function alongRunway(state: SimState, x: number): number {
  return runwayOps(state).dir * x;
}

/** Position along the runway in use (09 frame) → world x. */
export function worldX(state: SimState, u: number): number {
  return runwayOps(state).dir * u;
}

// ── Traffic lookups ───────────────────────────────────────────────────────────

export function listAircraft(state: SimState): Aircraft[] {
  return [...state.aircraft.values()];
}

/** Aircraft currently occupying the runway (incl. departures before the far end). */
export function runwayOccupants(state: SimState): Aircraft[] {
  return listAircraft(state).filter(
    (ac) =>
      ac.phase !== "CRASHED" &&
      ((ac.onGround && isOnRunway(ac.x, ac.y)) ||
        (ac.phase === "CLIMB" && ac.climbDir * ac.x < RUNWAY.endX && ac.alt < 300)),
  );
}

export function emergencyActive(state: SimState): boolean {
  return listAircraft(state).some((a) => a.emergency && (!a.onGround || a.phase === "LANDING"));
}
