/**
 * One aircraft as the engine tracks it. The renderer gets the trimmed-down
 * `AircraftSnapshot` instead (see snapshot.ts).
 */
import type { AircraftPerformance, Emergency, FlightInfo, GateId, Phase } from "./types";

interface Waypoint {
  x: number;
  y: number;
  alt: number;
}

export interface Aircraft {
  id: string;
  callsign: string;
  perf: AircraftPerformance;
  flight: FlightInfo;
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
  clearedTakeoff: boolean;
  holdPosition: boolean;
  trafficHold: boolean;
  /** Remaining taxi route (node ids, next target first). */
  route: string[];
  /** Missed-approach / departure waypoints. */
  waypoints: Waypoint[];
  holdAlt: number | null;
  final: { d0: number; e0: number; a0: number } | null;
  exitNode: string | null;
  exitSpeed: number;
  turnaroundElapsed: number;
  /** Turnaround length incl. any maintenance extension, sim seconds. */
  turnaroundTotal: number;
  maintenanceDone: boolean;
  shortFinalWarned: boolean;
  /** Weather-related missed approach already rolled for this final. */
  finalRiskChecked: boolean;
  emergency: Emergency | null;
  crashTimer: number;
  departureFix: { x: number; y: number };
  /** Direction of the runway it took off from (+1 east, -1 west). */
  climbDir: 1 | -1;
  /** De-icing added to this turnaround, sim seconds (0 = none). */
  deiceTime: number;
  /** Bird strike: debris check due when it vacates the runway, then an airframe check at the gate. */
  birdStrike: "RUNWAY" | "GATE" | null;
}
