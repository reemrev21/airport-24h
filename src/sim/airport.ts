/**
 * Phase 1 airport layout: one runway (09/27, landing and departing on 09),
 * parallel taxiway A, apron lane B and four gates.
 *
 * Ground traffic flows one way (westbound) so that aircraft never meet head-on:
 *   arrivals land eastbound → exit north → taxi west on A → apron B → gate
 *   departures push back onto B → west → A → hold short 09 → line up.
 */
import { TaxiGraph } from "./graph";
import type { GateId } from "./types";

export const RUNWAY = {
  name: "09",
  /** Threshold (landing / takeoff start) x. */
  thresholdX: -1250,
  endX: 1250,
  width: 45,
  /** Touchdown zone x. */
  touchdownX: -950,
} as const;

/** Final approach geometry, on the extended centreline (y = 0). */
export const APPROACH = {
  /** Final approach fix: start of the glide path. */
  fafX: RUNWAY.thresholdX - 4000,
  /** Intermediate fix: aircraft are vectored here. */
  ifX: RUNWAY.thresholdX - 7500,
  /** Altitude at the intermediate fix, m. */
  ifAlt: 600,
  /** Holding orbit (south of the inbound course). */
  hold: { x: RUNWAY.thresholdX - 9000, y: -3200, radius: 1900 },
  /** Base holding altitude and stack spacing, m. */
  holdBaseAlt: 900,
  holdStep: 200,
  /** Missed approach: climb straight ahead to here then return to the hold. */
  missed: [
    { x: RUNWAY.endX + 2500, y: 0, alt: 600 },
    { x: RUNWAY.endX + 2500, y: -4000, alt: 900 },
    { x: RUNWAY.thresholdX - 5000, y: -5000, alt: 900 },
  ],
} as const;

/** Departures climb out east then are handed off when this far from the field. */
export const DEPARTURE_HANDOFF_RADIUS = 9000;

/** Arrivals appear at this distance from the intermediate fix. */
export const ARRIVAL_SPAWN_DISTANCE = 9000;

/** Rectangle considered "the runway" for occupancy checks. */
export function isOnRunway(x: number, y: number): boolean {
  return x >= RUNWAY.thresholdX - 60 && x <= RUNWAY.endX + 60 && Math.abs(y) <= 55;
}

export interface RunwayExit {
  /** Node on the runway centreline where the exit begins. */
  runwayNode: string;
  /** Exit is usable at up to this ground speed, m/s. */
  maxSpeed: number;
}

export const GATES: Record<GateId, { node: string; laneNode: string; x: number; y: number }> = {
  G1: { node: "G1", laneNode: "G1B", x: -270, y: 400 },
  G2: { node: "G2", laneNode: "G2B", x: -90, y: 400 },
  G3: { node: "G3", laneNode: "G3B", x: 90, y: 400 },
  G4: { node: "G4", laneNode: "G4B", x: 270, y: 400 },
};
export const GATE_IDS = Object.keys(GATES) as GateId[];

/** Waiting point for arrivals without a gate (just before the apron). */
export const WAIT_NODE = "AB2";
export const HOLD_SHORT_NODE = "HS09";
export const LINE_UP_NODE = "LU09";

export const EXITS: RunwayExit[] = [
  { runwayNode: "X3R", maxSpeed: 18 },
  { runwayNode: "X4R", maxSpeed: 18 },
  { runwayNode: "X5R", maxSpeed: 9 },
];

export function buildAirportGraph(): TaxiGraph {
  const g = new TaxiGraph();
  // Runway exit entries (on the centreline) and exits.
  g.addNode("X3R", 350, 0).addNode("A3", 500, 180);
  g.addNode("X4R", 750, 0).addNode("A4", 900, 180);
  g.addNode("X5R", 1180, 0).addNode("X5M", 1250, 60).addNode("A5", 1250, 180);
  // Taxiway A (westbound).
  g.addNode("AB2", 400, 180).addNode("AB1", -450, 180).addNode("AW", -1250, 180);
  // Hold short, line up.
  g.addNode(HOLD_SHORT_NODE, -1250, 85).addNode("LU1", -1245, 25).addNode(LINE_UP_NODE, -1190, 0);
  // Apron lane B (westbound) and gates.
  g.addNode("BE", 400, 300).addNode("BW", -450, 300);
  for (const gate of Object.values(GATES)) {
    g.addNode(gate.laneNode, gate.x, 300).addNode(gate.node, gate.x, gate.y);
    g.addEdge(gate.laneNode, gate.node);
  }

  g.chain("X3R", "A3");
  g.chain("X4R", "A4");
  g.chain("X5R", "X5M", "A5");
  g.chain("A5", "A4", "A3", "AB2", "BE", "G4B", "G3B", "G2B", "G1B", "BW", "AB1", "AW", HOLD_SHORT_NODE);
  g.chain(HOLD_SHORT_NODE, "LU1", LINE_UP_NODE);
  return g;
}

/** Taxi graph edges as line segments, for the renderer and radar. */
export function drawableEdges(g: TaxiGraph): Array<[[number, number], [number, number]]> {
  return g.allEdges().map((e) => {
    const a = g.node(e.from);
    const b = g.node(e.to);
    return [
      [a.x, a.y],
      [b.x, b.y],
    ];
  });
}
