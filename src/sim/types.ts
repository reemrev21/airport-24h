/**
 * Shared simulation types.
 *
 * Coordinate system (simulation space, metres):
 *   x  → east, y → north, alt → height above ground.
 *   heading is radians, 0 = east, counter-clockwise positive (math convention).
 * The renderer maps (x, alt, y) to three.js (x, alt, -y).
 */

export type AircraftTypeCode = "A320" | "B737" | "B777";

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

export type GateId = "G1" | "G2" | "G3" | "G4";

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

export interface TurnaroundTask {
  key: "DEBOARD" | "BAGGAGE" | "FUEL" | "CLEAN" | "BOARD";
  label: string;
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
  /** Scheduled departure (takeoff) time, sim seconds. */
  std: number;
  /** Actual times, sim seconds. */
  ata: number | null;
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
}

export type IncidentKind =
  | "COLLISION"
  | "RUNWAY_INCURSION"
  | "SEPARATION_LOSS";

export type EventLevel = "info" | "warn" | "alert";

export interface SimEvent {
  id: number;
  time: number;
  level: EventLevel;
  message: string;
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
  score: number;
}

export interface GateStatus {
  id: GateId;
  occupiedBy: string | null;
  reservedBy: string | null;
}

export interface SimSnapshot {
  time: number;
  /** Game clock, minutes since 00:00 of day 1. */
  clockMinutes: number;
  timeScale: number;
  paused: boolean;
  aircraft: AircraftSnapshot[];
  gates: GateStatus[];
  runwayOccupiedBy: string[];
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
