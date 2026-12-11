/**
 * Daily flight schedule. Each airframe arrives, turns around at a gate and
 * departs again under a new flight number. Traffic density follows the clock
 * with morning and evening peaks.
 */
import { AIRCRAFT_TYPES, CLOCK_FACTOR } from "./constants";
import { Rng } from "./rng";
import type { AircraftTypeCode, GateId } from "./types";

export interface Airline {
  code: string;
  name: string;
}

/** Fictional carriers. */
export const AIRLINES: readonly Airline[] = [
  { code: "AXR", name: "Aerix" },
  { code: "KST", name: "Kestrel Air" },
  { code: "NMB", name: "Nimbus Airways" },
  { code: "SLR", name: "Solaria" },
  { code: "PGN", name: "Penguin Air" },
];

const SHORT_HAUL = ["NRT", "HND", "KIX", "PVG", "PEK", "TPE", "HKG", "MNL", "FUK", "CJU"];
const LONG_HAUL = ["SFO", "LAX", "JFK", "FRA", "CDG", "LHR", "SIN", "SYD", "DXB", "YVR"];

/** Arrivals per game hour, indexed by clock hour (0–23). */
export const HOURLY_ARRIVALS: readonly number[] = [
  1, 1, 0, 0, 1, 2, // 00–05
  3, 4, 4, 3, 3, 2, // 06–11
  3, 3, 2, 3, 3, 4, // 12–17
  4, 3, 3, 2, 2, 1, // 18–23
];

/** Sim seconds an arrival typically needs from spawn to touchdown. */
export const APPROACH_DURATION = 180;
/** Minimum spacing between scheduled arrivals, sim seconds. */
export const MIN_ARRIVAL_SPACING = 50;
/** Sim seconds budgeted from touchdown to gate (landing roll + taxi-in) plus slack, before off-block. */
export const GROUND_ALLOWANCE = 160;

export interface ScheduledFlight {
  id: string;
  type: AircraftTypeCode;
  airline: Airline;
  arrivalCallsign: string;
  departureCallsign: string;
  origin: string;
  destination: string;
  /** Scheduled touchdown (null for aircraft that start the day at a gate). */
  sta: number | null;
  std: number;
  /** When the aircraft enters the simulation. */
  spawnTime: number;
  /** Gate for aircraft that start the day parked. */
  startGate?: GateId;
  /** Turnaround already complete fraction for parked starters. */
  startProgress?: number;
}

const GAME_HOUR = 3600 / CLOCK_FACTOR;

function flightNumbers(rng: Rng, airline: Airline, used: Set<string>): [string, string] {
  for (;;) {
    const n = rng.int(10, 899) * 2 + 1; // odd arrivals, even departures
    const arr = `${airline.code}${n}`;
    const dep = `${airline.code}${n + 1}`;
    if (!used.has(arr) && !used.has(dep)) {
      used.add(arr);
      used.add(dep);
      return [arr, dep];
    }
  }
}

/** Opening-day traffic mix: type and weight. */
export const BASE_FLEET: ReadonlyArray<[AircraftTypeCode, number]> = [
  ["A320", 4],
  ["B737", 4],
  ["B777", 2],
];

/** A grown airport: wide-bodies on more routes, the A380 once a code F stand exists. */
export function fleetFor(options: { growth?: number; heavyGate?: boolean }): Array<[AircraftTypeCode, number]> {
  const g = Math.max(0, Math.min(1, options.growth ?? 0));
  const fleet: Array<[AircraftTypeCode, number]> = [
    ["A320", 4],
    ["B737", 4 - g],
    ["B777", 2],
    ["B787", 0.5 + 1.5 * g],
  ];
  if (options.heavyGate) fleet.push(["A380", 0.8]);
  return fleet;
}

const LONG_HAUL_TYPES: ReadonlySet<AircraftTypeCode> = new Set(["B777", "B787", "A380"]);

export function makeFlight(
  rng: Rng,
  used: Set<string>,
  index: number,
  sta: number | null,
  stdOverride?: number,
  fleet: ReadonlyArray<[AircraftTypeCode, number]> = BASE_FLEET,
): ScheduledFlight {
  const type = rng.weighted(fleet);
  const airline = rng.pick(AIRLINES);
  const [arrivalCallsign, departureCallsign] = flightNumbers(rng, airline, used);
  const pool = LONG_HAUL_TYPES.has(type) ? LONG_HAUL : SHORT_HAUL;
  const origin = rng.pick(pool);
  let destination = rng.pick(pool);
  if (destination === origin) destination = pool[(pool.indexOf(origin) + 1) % pool.length]!;
  const turnaround = AIRCRAFT_TYPES[type].turnaround;
  const std =
    stdOverride ?? (sta ?? 0) + turnaround + GROUND_ALLOWANCE + Math.round(rng.range(0, 60));
  return {
    id: `F${String(index).padStart(3, "0")}`,
    type,
    airline,
    arrivalCallsign,
    departureCallsign,
    origin,
    destination,
    sta,
    std,
    spawnTime: sta === null ? 0 : sta - APPROACH_DURATION,
  };
}

export interface ScheduleOptions {
  /** Multiplies the hourly arrival rate (sandbox traffic, scenarios). */
  density?: number;
  /** Game hours to cover. */
  hours?: number;
  /** Arrivals for game hour `h` since the start, overriding the daily curve (endless mode). */
  rate?: (h: number) => number;
  /** Traffic mix; the opening-day mix by default. */
  fleet?: ReadonlyArray<[AircraftTypeCode, number]>;
}

/** Endless mode: traffic starts light and keeps building to what one runway can just about take. */
export function endlessRate(h: number): number {
  return Math.min(7, 2.5 + 0.45 * h);
}

/**
 * Builds the schedule from `startHour`, beginning at sim time 0: one day by
 * default, following the daily traffic curve.
 */
export function generateSchedule(seed: number, startHour = 6, options: ScheduleOptions = {}): ScheduledFlight[] {
  const { density = 1, hours = 24, rate, fleet = BASE_FLEET } = options;
  const rng = new Rng(seed);
  const used = new Set<string>();
  const flights: ScheduledFlight[] = [];

  // Two aircraft start the day parked, with early departures.
  // The A380 only fits the code F stand, so a parked starter never is one.
  const parked = (f: ScheduledFlight) => {
    if (f.type === "A380") f.type = "B777";
    return f;
  };
  const g1 = parked(makeFlight(rng, used, flights.length, null, 100, fleet));
  g1.startGate = "G1";
  g1.startProgress = 0.6;
  flights.push(g1);
  const g3 = parked(makeFlight(rng, used, flights.length, null, 190, fleet));
  g3.startGate = "G3";
  g3.startProgress = 0.3;
  flights.push(g3);

  let lastSta = -Infinity;
  for (let h = 0; h < hours; h++) {
    const clockHour = (startHour + h) % 24;
    const expected = rate ? rate(h) : (HOURLY_ARRIVALS[clockHour] ?? 0) * density;
    const whole = Math.floor(expected);
    const count = whole + (expected > whole && rng.next() < expected - whole ? 1 : 0);
    const hourStart = h * GAME_HOUR;
    const times: number[] = [];
    for (let i = 0; i < count; i++) {
      times.push(hourStart + ((i + rng.range(0.15, 0.85)) / count) * GAME_HOUR);
    }
    times.sort((a, b) => a - b);
    for (const t of times) {
      const sta = Math.round(Math.max(t, lastSta + MIN_ARRIVAL_SPACING, APPROACH_DURATION + 20));
      lastSta = sta;
      flights.push(makeFlight(rng, used, flights.length, sta, undefined, fleet));
    }
  }
  return flights.sort((a, b) => a.spawnTime - b.spawnTime);
}
