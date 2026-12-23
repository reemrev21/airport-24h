/**
 * Shared simulation types.
 *
 * Coordinate system (simulation space, metres):
 *   x  → east, y → north, alt → height above ground.
 *   heading is radians, 0 = east, counter-clockwise positive (math convention).
 * The renderer maps (x, alt, y) to three.js (x, alt, -y).
 *
 * Words the player reads are `Words`: a message key and arguments that the
 * main thread puts into the player's language (see src/i18n).
 */
import type { Words } from "@/i18n/text";

export type AircraftTypeCode = "A320" | "B737" | "B777" | "B787" | "A380";

export interface AircraftPerformance {
  code: AircraftTypeCode;
  /** Display name. */
  name: string;
  /** Metres. Used for rendering scale and ground separation. */
  length: number;
  wingspan: number;
  /** Approach / landing reference speed, m/s. */
  vApproach: number;
  vRef: number;
  /** Rotation speed for takeoff, m/s. */
  vRotate: number;
  /** Climb speed, m/s. */
  vClimb: number;
  /** Max ground acceleration during takeoff roll, m/s². */
  takeoffAccel: number;
  /** Braking deceleration on landing rollout, m/s². */
  landingDecel: number;
  /** Climb rate, m/s. */
  climbRate: number;
  /** Turnaround duration at the gate, sim seconds. */
  turnaround: number;
  /** Passenger seats (cosmetic / turnaround weighting). */
  seats: number;
}

export type Phase =
  // arrival
  | "APPROACH"
  | "HOLDING"
  | "FINAL"
  | "GO_AROUND"
  | "LANDING"
  | "TAXI_IN"
  | "AWAITING_GATE"
  | "TURNAROUND"
  | "READY"
  // departure
  | "PUSHBACK"
  | "AWAITING_TAXI"
  | "TAXI_OUT"
  | "HOLD_SHORT"
  | "LINE_UP"
  | "TAKEOFF_ROLL"
  | "CLIMB"
  | "DEPARTED"
  // terminal failure
  | "CRASHED";

export type GateId = "G1" | "G2" | "G3" | "G4" | "G5" | "G6";

export type CommandType =
  | "CLEAR_TO_LAND"
  | "HOLD"
  | "GO_AROUND"
  | "ASSIGN_GATE"
  | "HOLD_POSITION"
  | "RESUME_TAXI"
  | "PUSHBACK"
  | "TAXI_TO_RUNWAY"
  | "LINE_UP_AND_WAIT"
  | "CLEARED_FOR_TAKEOFF";

export type Command =
  | { type: Exclude<CommandType, "ASSIGN_GATE">; aircraftId: string }
  | { type: "ASSIGN_GATE"; aircraftId: string; gate: GateId };

export interface CommandResult {
  ok: boolean;
  reason?: Words;
}

export interface TurnaroundTask {
  /** Named on screen by key (`ui.task.<key>`). */
  key: "DEBOARD" | "BAGGAGE" | "FUEL" | "CLEAN" | "BOARD" | "DEICE";
  /** 0..1 */
  progress: number;
}

export interface FlightInfo {
  /** Arrival flight number, e.g. AXR217. */
  arrivalCallsign: string;
  /** Departure flight number of the same airframe. */
  departureCallsign: string;
  airline: string;
  origin: string;
  destination: string;
  /** Scheduled arrival (touchdown) time, sim seconds. null = originated at gate. */
  sta: number | null;
  /** Scheduled off-block (pushback) time, sim seconds — the airline STD. */
  std: number;
  /** Actual touchdown, sim seconds. */
  ata: number | null;
  /** Actual off-block (pushback approved), sim seconds. Departure punctuality is judged here. */
  offBlock: number | null;
  /** Actual takeoff, sim seconds. */
  atd: number | null;
}

export interface AircraftSnapshot {
  id: string;
  callsign: string;
  type: AircraftTypeCode;
  phase: Phase;
  x: number;
  y: number;
  alt: number;
  heading: number;
  pitch: number;
  speed: number;
  verticalSpeed: number;
  onGround: boolean;
  gate: GateId | null;
  clearedToLand: boolean;
  holdPosition: boolean;
  /** True while stopped by traffic ahead. */
  trafficHold: boolean;
  turnaround: TurnaroundTask[] | null;
  flight: FlightInfo;
  available: CommandType[];
  /** Planned ground path as world points (for drawing). */
  route: Array<[number, number]>;
  emergency: Emergency | null;
}

export interface Emergency {
  /** FUEL: low fuel, land soon. ENGINE: engine failure — fire crews meet it and it stops on the runway. */
  kind: "FUEL" | "ENGINE";
  declaredAt: number;
  /** Must be on the ground by this sim time. */
  deadline: number;
  /** Deadline passed while still airborne (already penalised). */
  overdue: boolean;
  /** ENGINE only: fire crews inspecting the stopped aircraft on the runway until this sim time. */
  inspectUntil: number | null;
}

export type WeatherKind = "CLEAR" | "CLOUDY" | "RAIN" | "FOG" | "STORM" | "SNOW";

/** Runway direction in use: 09 lands and departs eastbound, 27 westbound. */
export type RunwayId = "09" | "27";

export interface Weather {
  kind: WeatherKind;
  /** Direction the wind blows from, degrees. */
  windFrom: number;
  /** Knots. */
  windSpeed: number;
  /** Metres. */
  visibility: number;
}

export interface RunwayClosure {
  kind: "INSPECTION" | "BIRD_STRIKE" | "SNOW_REMOVAL";
  reason: Words;
  until: number;
}

/** Operational events the engine can throw at the controller. */
export type RandomEventKind =
  | "FUEL_EMERGENCY"
  | "ENGINE_FAILURE"
  | "GATE_FAILURE"
  | "MAINTENANCE"
  | "RUNWAY_INSPECTION"
  | "BIRD_STRIKE"
  | "STRONG_WIND"
  | "ORIGIN_DELAY"
  | "DIVERSION";

/** A scripted event: fired at `at` (sim seconds), retried until it can happen. */
export interface ScriptedEvent {
  at: number;
  event?: RandomEventKind;
  weather?: WeatherKind;
}

export type IncidentKind =
  | "COLLISION"
  | "RUNWAY_INCURSION"
  | "SEPARATION_LOSS"
  | "EMERGENCY_DELAY";

export type EventLevel = "info" | "warn" | "alert";

export interface SimEvent {
  id: number;
  time: number;
  level: EventLevel;
  message: Words;
  aircraftIds: string[];
}

export interface Stats {
  arrivals: number;
  departures: number;
  onTimeMovements: number;
  completedMovements: number;
  /** Sum of positive delays, sim seconds. */
  totalDelay: number;
  collisions: number;
  runwayIncursions: number;
  separationLosses: number;
  /** Emergencies not on the ground by their deadline. */
  emergencyFailures: number;
  /** Emergencies landed before their deadline. */
  emergencyLandings: number;
  score: number;
}

export interface GateStatus {
  id: GateId;
  occupiedBy: string | null;
  reservedBy: string | null;
  /** Equipment failure: unusable until this sim time. */
  outOfServiceUntil: number | null;
}

export type ModeId = "tutorial" | "endless" | "scenario" | "sandbox" | "observe" | "career";

export interface SessionGoal {
  /** Stable across snapshots (React key). */
  id: string;
  label: Words;
  /** Current value, formatted. */
  value: Words;
  /** What it must reach, formatted; "" when there is no target. */
  target: Words;
  state: "met" | "open" | "failed";
}

export interface SessionResult {
  /** won / lost: a scenario's verdict. over: an endless run came to its end. */
  outcome: "won" | "lost" | "over";
  title: Words;
  reason: Words;
}

/** Judges a session from the running stats. */
export interface SessionRules {
  mode: ModeId;
  title: Words;
  endsAt: number | null;
  strikesMax: number | null;
  evaluate(stats: Stats, time: number): { goals: SessionGoal[]; result: SessionResult | null };
}

/** What the current game mode asks of the player and how it is going. */
export interface SessionStatus {
  mode: ModeId;
  title: Words;
  /** The automatic controller is issuing clearances. */
  autopilot: boolean;
  /** Sim time the session ends at (scenarios), null if open-ended. */
  endsAt: number | null;
  goals: SessionGoal[];
  /** Endless: incidents so far against the number that ends the run. */
  strikes: { used: number; max: number } | null;
  result: SessionResult | null;
  /** The controller's grade, once the session has ended. */
  evaluation: Evaluation | null;
}

export type Grade = "S" | "A" | "B" | "C" | "D";

export interface EvaluationPart {
  /** Named on screen by key (`ui.eval.<key>`). */
  key: "safety" | "punctuality" | "throughput" | "emergency";
  /** 0–100. */
  score: number;
  note: Words;
}

export interface Evaluation {
  grade: Grade;
  /** Weighted total, 0–100. */
  total: number;
  parts: EvaluationPart[];
}

/**
 * Airport facilities bought in career mode (or switched on in a scenario).
 * EXTRA_GATES: gates G5 and G6. HEAVY_GATE: a code F stand for the A380.
 * RAPID_EXITS: high-speed exits. CAT3: low-visibility landing system.
 * SNOW_FLEET: more ploughs and de-icing rigs. GROUND_CREW: faster turnarounds.
 */
export type FacilityId = "EXTRA_GATES" | "HEAVY_GATE" | "RAPID_EXITS" | "CAT3" | "SNOW_FLEET" | "GROUND_CREW";

export interface SimSnapshot {
  time: number;
  /** Game clock, minutes since 00:00 of day 1. */
  clockMinutes: number;
  /** Game clock at sim time 0, minutes. */
  clockStart: number;
  session: SessionStatus;
  /** Events the sandbox can set off right now. */
  triggerable: RandomEventKind[];
  timeScale: number;
  paused: boolean;
  aircraft: AircraftSnapshot[];
  gates: GateStatus[];
  runwayOccupiedBy: string[];
  runwayClosure: RunwayClosure | null;
  /** Active runway direction. */
  runway: RunwayId;
  /** Change of direction announced and waiting for the field to clear. */
  runwayChange: RunwayId | null;
  /** Snow on the runway, 0 (bare) … 1 (needs clearing now). */
  runwaySnow: number;
  weather: Weather;
  /** Facilities of this airport (layout and equipment). */
  facilities: FacilityId[];
  stats: Stats;
  events: SimEvent[];
  upcoming: UpcomingFlight[];
}

export interface UpcomingFlight {
  callsign: string;
  type: AircraftTypeCode;
  kind: "ARR" | "DEP";
  scheduled: number;
  origin: string;
}
