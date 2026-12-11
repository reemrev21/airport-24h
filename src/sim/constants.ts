import type { AircraftPerformance, AircraftTypeCode } from "./types";

/** Fixed simulation step, seconds. */
export const SIM_STEP = 0.1;

/**
 * Game clock compression: game seconds per simulated second.
 * Aircraft move at physical speed; the clock runs faster so that a whole
 * 24h day fits in a play session (24h ≈ 2.4h of real time at 1x).
 */
export const CLOCK_FACTOR = 10;

/** Day starts at 06:00. */
export const START_CLOCK_MINUTES = 6 * 60;

/** A movement within this many sim seconds of schedule counts as on time (15 game min). */
export const ON_TIME_TOLERANCE = (15 * 60) / CLOCK_FACTOR;

export const AIRCRAFT_TYPES: Record<AircraftTypeCode, AircraftPerformance> = {
  A320: {
    code: "A320",
    name: "Airbus A320",
    length: 37.6,
    wingspan: 35.8,
    vApproach: 85,
    vRef: 70,
    vRotate: 75,
    vClimb: 120,
    takeoffAccel: 2.4,
    landingDecel: 2.6,
    climbRate: 12,
    turnaround: 110,
    seats: 180,
  },
  B737: {
    code: "B737",
    name: "Boeing 737-800",
    length: 39.5,
    wingspan: 35.8,
    vApproach: 85,
    vRef: 72,
    vRotate: 77,
    vClimb: 120,
    takeoffAccel: 2.3,
    landingDecel: 2.6,
    climbRate: 12,
    turnaround: 110,
    seats: 189,
  },
  B777: {
    code: "B777",
    name: "Boeing 777-300ER",
    length: 73.9,
    wingspan: 64.8,
    vApproach: 90,
    vRef: 77,
    vRotate: 82,
    vClimb: 130,
    takeoffAccel: 1.9,
    landingDecel: 2.3,
    climbRate: 10,
    turnaround: 170,
    seats: 396,
  },
  B787: {
    code: "B787",
    name: "Boeing 787-9",
    length: 62.8,
    wingspan: 60.1,
    vApproach: 88,
    vRef: 74,
    vRotate: 80,
    vClimb: 128,
    takeoffAccel: 2.0,
    landingDecel: 2.4,
    climbRate: 11,
    turnaround: 150,
    seats: 290,
  },
  A380: {
    code: "A380",
    name: "Airbus A380-800",
    length: 72.7,
    wingspan: 79.8,
    vApproach: 90,
    vRef: 72,
    vRotate: 80,
    vClimb: 130,
    takeoffAccel: 1.7,
    landingDecel: 2.2,
    climbRate: 9,
    turnaround: 200,
    seats: 525,
  },
};

// ── Flight model ────────────────────────────────────────────────────────────
/** Standard rate turn, rad/s (3°/s). */
export const TURN_RATE = (3 * Math.PI) / 180;
export const AIR_ACCEL = 1.2;
export const DESCENT_RATE = 8;
export const GLIDE_SLOPE = (3 * Math.PI) / 180;

// ── Ground model ────────────────────────────────────────────────────────────
export const TAXI_SPEED = 14;
export const TAXI_TURN_SPEED = 6;
export const TAXI_ACCEL = 1.5;
export const TAXI_DECEL = 2.5;
export const PUSHBACK_SPEED = 2.5;
/** Speed at which a landing aircraft may vacate via a high-speed exit. */
export const EXIT_SPEED = 16;
/** Speed for a 90° exit at the runway end. */
export const END_EXIT_SPEED = 8;
/** Ground heading slew, rad/s (visual smoothing). */
export const GROUND_TURN_RATE = (40 * Math.PI) / 180;

// ── Separation / detection ─────────────────────────────────────────────────
/** Ground aircraft stop when traffic is this close ahead (m, nose-to-tail plus margin). */
export const GROUND_FOLLOW_DISTANCE = 70;
export const GROUND_FOLLOW_CONE = (40 * Math.PI) / 180;
/** Horizontal / vertical minima for airborne separation loss. */
export const AIR_SEP_HORIZONTAL = 900;
export const AIR_SEP_VERTICAL = 100;
/** Distance from threshold at which a landing aircraft needs a clear runway. */
export const SHORT_FINAL = 2000;

// ── Scoring ─────────────────────────────────────────────────────────────────
export const SCORE = {
  movement: 100,
  onTimeBonus: 50,
  /** Per game minute of delay beyond tolerance. */
  delayPerMinute: 2,
  collision: 1500,
  runwayIncursion: 400,
  separationLoss: 150,
  /** Emergency landed before its deadline. */
  emergencyLanded: 200,
  /** Emergency still airborne at its deadline. */
  emergencyDelay: 600,
} as const;

// ── Random events ───────────────────────────────────────────────────────────
/** Sim seconds between random operational events (×10 for game time). */
export const EVENT_INTERVAL: readonly [number, number] = [150, 300];
/** A fuel emergency must be on the ground within this many sim seconds (45 game min). */
export const FUEL_EMERGENCY_WINDOW = 270;
/** An engine-failure emergency must be on the ground within this many sim seconds (55 game min). */
export const ENGINE_FAILURE_WINDOW = 330;
/** Fire crews inspect an engine-failure aircraft stopped on the runway for this long, sim seconds. */
export const ARFF_INSPECTION = 45;

// ── Snow ────────────────────────────────────────────────────────────────────
/** Sim seconds of snowfall for the runway to go from bare to fully covered. */
export const SNOW_BUILDUP = 420;
/** Sim seconds for full cover to melt once it stops snowing. */
export const SNOW_MELT = 300;
/** Snow cover from which the runway is closed for clearing at the next gap in arrivals. */
export const SNOW_CLEARING_AT = 0.6;
/** Snow cover at which the runway is closed for clearing whatever is on the way in. */
export const SNOW_CLEARING_FORCED = 0.9;
/** De-icing added to a departure's turnaround while it snows, sim seconds. */
export const DEICE_TIME = 30;

// ── Runway direction ────────────────────────────────────────────────────────
/** Minimum sim seconds between announcing a change of runway and making it. */
export const RUNWAY_CHANGE_MIN = 30;
