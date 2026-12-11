/**
 * Airport layout: one runway (09/27), parallel taxiway A, apron lane B and
 * four gates — six once the terminal is extended, one of them a code F stand.
 *
 * Ground traffic flows one way so that aircraft never meet head-on, and the
 * direction follows the runway in use. On 09 (the usual, easterly wind):
 *   arrivals land eastbound → exit north → taxi west on A → apron B → gate
 *   departures push back onto B → west → A → hold short 09 → line up.
 * On 27 everything is mirrored east–west and runs the other way round.
 *
 * Runway geometry below is written for 09. Along-runway positions ("u") are
 * world x times the runway's `dir`, so 09 values work for 27 unchanged.
 */
import { TaxiGraph } from "./graph";
import type { GateId, RunwayId } from "./types";

/** Physical runway, in world x. Also the 09 along-runway frame. */
export const RUNWAY = {
  /** 09 threshold (landing / takeoff start) x. */
  thresholdX: -1250,
  endX: 1250,
  width: 45,
  /** 09 touchdown zone x. */
  touchdownX: -950,
} as const;

/** Final approach geometry for 09, on the extended centreline (y = 0). */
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

export interface RunwayExit {
  /** Node on the runway centreline where the exit begins. */
  runwayNode: string;
  /** Exit is usable at up to this ground speed, m/s. */
  maxSpeed: number;
}

/** What changes with the direction of operations. */
export interface RunwayOps {
  id: RunwayId;
  other: RunwayId;
  /** +1 for 09 (eastbound), -1 for 27. World x = dir × along-runway u. */
  dir: 1 | -1;
  /** Takeoff / landing heading, radians (sim convention). */
  heading: number;
  /** Direction of travel in compass degrees, for wind components. */
  course: number;
  holdShort: string;
  lineUp: string;
  /** Runway exits in landing order. */
  exits: RunwayExit[];
}

export const RUNWAYS: Record<RunwayId, RunwayOps> = {
  "09": {
    id: "09",
    other: "27",
    dir: 1,
    heading: 0,
    course: 90,
    holdShort: "HS09",
    lineUp: "LU09",
    exits: [
      { runwayNode: "X3R", maxSpeed: 18 },
      { runwayNode: "X4R", maxSpeed: 18 },
      { runwayNode: "X5R", maxSpeed: 9 },
    ],
  },
  "27": {
    id: "27",
    other: "09",
    dir: -1,
    heading: Math.PI,
    course: 270,
    holdShort: "HS27",
    lineUp: "LU27",
    exits: [
      { runwayNode: "W3R", maxSpeed: 18 },
      { runwayNode: "W4R", maxSpeed: 18 },
      { runwayNode: "W5R", maxSpeed: 9 },
    ],
  },
};

/** Departures climb out east then are handed off when this far from the field. */
export const DEPARTURE_HANDOFF_RADIUS = 9000;

/** Arrivals appear at this distance from the intermediate fix. */
export const ARRIVAL_SPAWN_DISTANCE = 9000;

/** Rectangle considered "the runway" for occupancy checks. */
export function isOnRunway(x: number, y: number): boolean {
  return x >= RUNWAY.thresholdX - 60 && x <= RUNWAY.endX + 60 && Math.abs(y) <= 55;
}

export interface Gate {
  id: GateId;
  node: string;
  laneNode: string;
  x: number;
  y: number;
  /** Takes the A380 (code F stand). */
  heavy: boolean;
}

/** Facilities that change the field itself. */
export interface LayoutOptions {
  /** Terminal extended east and west: gates G5 and G6; the apron lane runs out to the exit-3 taxiways. */
  extraGates?: boolean;
  /** G2 rebuilt as a code F stand for the A380. */
  heavyGate?: boolean;
}

/** One airport: its gates and the taxi graphs for both directions. */
export interface AirportLayout {
  gates: Record<GateId, Gate>;
  /** In gate-number order. */
  gateIds: GateId[];
  /** The code F stand, if there is one. */
  heavyGate: GateId | null;
  /** Waiting point for arrivals without a gate, per runway direction. */
  wait: Record<RunwayId, string>;
  graphs: Record<RunwayId, TaxiGraph>;
  /** Apron lane B runs between x = ±apronEdge. */
  apronEdge: number;
}

const BASE_GATES: Array<[GateId, number]> = [
  ["G1", -270],
  ["G2", -90],
  ["G3", 90],
  ["G4", 270],
];
const EXTRA_GATES: Array<[GateId, number]> = [
  ["G5", 450],
  ["G6", -450],
];

/** Gate row and apron lane, world y. */
const GATE_Y = 400;
const LANE_Y = 300;

export function airportLayout(options: LayoutOptions = {}): AirportLayout {
  const list = options.extraGates ? [...BASE_GATES, ...EXTRA_GATES] : BASE_GATES;
  const heavyGate: GateId | null = options.heavyGate ? "G2" : null;
  const gates = Object.fromEntries(
    list.map(([id, x]) => [id, { id, node: id, laneNode: `${id}B`, x, y: GATE_Y, heavy: id === heavyGate }]),
  ) as Record<GateId, Gate>;
  const extended = options.extraGates === true;
  const apronEdge = extended ? 500 : 400;
  const graphs = {
    "09": buildGraph(gates, apronEdge, "09"),
    "27": buildGraph(gates, apronEdge, "27"),
  };
  return {
    gates,
    gateIds: list.map(([id]) => id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))),
    heavyGate,
    // Once the terminal is extended the apron lane starts right at the exit-3 taxiway.
    wait: extended ? { "09": "A3", "27": "A3W" } : { "09": "AB2", "27": "AB1" },
    graphs,
    apronEdge,
  };
}

/** The opening field: four gates, no code F stand. */
export const BASE_LAYOUT = airportLayout();
export const GATES = BASE_LAYOUT.gates;
export const GATE_IDS = BASE_LAYOUT.gateIds;

/** Runway 09 points (kept for tests and callers that predate runway 27). */
export const WAIT_NODE = BASE_LAYOUT.wait["09"];
export const HOLD_SHORT_NODE = RUNWAYS["09"].holdShort;
export const LINE_UP_NODE = RUNWAYS["09"].lineUp;
export const EXITS = RUNWAYS["09"].exits;

/**
 * Taxi graph of the opening field for one direction of operations. Both
 * graphs hold every node of the field (so a route planned on one stays
 * drawable and followable after a change of direction); only the one-way
 * edges differ.
 */
export function buildAirportGraph(runway: RunwayId = "09"): TaxiGraph {
  return BASE_LAYOUT.graphs[runway];
}

function buildGraph(gates: Record<GateId, Gate>, edge: number, runway: RunwayId): TaxiGraph {
  const g = new TaxiGraph();
  const extended = edge > 400;
  // East exits (09 landings) and the 27 departure end.
  g.addNode("X3R", 350, 0).addNode("A3", 500, 180);
  g.addNode("X4R", 750, 0).addNode("A4", 900, 180);
  g.addNode("X5R", 1180, 0).addNode("X5M", 1250, 60).addNode("A5", 1250, 180);
  g.addNode("HS27", 1250, 85).addNode("LU1E", 1245, 25).addNode("LU27", 1190, 0);
  // West exits (27 landings) and the 09 departure end.
  g.addNode("W3R", -350, 0).addNode("A3W", -500, 180);
  g.addNode("W4R", -750, 0).addNode("A4W", -900, 180);
  g.addNode("W5R", -1180, 0).addNode("W5M", -1250, 60).addNode("AW", -1250, 180);
  g.addNode("HS09", -1250, 85).addNode("LU1", -1245, 25).addNode("LU09", -1190, 0);
  // Connectors between taxiway A and apron lane B: at x = ±400, or straight
  // up from the exit-3 junctions once the apron reaches them.
  g.addNode("BE", edge, LANE_Y).addNode("BW", -edge, LANE_Y);
  if (!extended) g.addNode("AB2", 400, 180).addNode("AB1", -400, 180);
  const east = extended ? ["A3"] : ["A3", "AB2"];
  const west = extended ? ["A3W"] : ["AB1", "A3W"];
  for (const gate of Object.values(gates)) {
    g.addNode(gate.laneNode, gate.x, LANE_Y).addNode(gate.node, gate.x, gate.y);
    g.addEdge(gate.laneNode, gate.node);
  }
  const lane = Object.values(gates)
    .sort((a, b) => b.x - a.x)
    .map((gate) => gate.laneNode);

  if (runway === "09") {
    g.chain("X3R", "A3");
    g.chain("X4R", "A4");
    g.chain("X5R", "X5M", "A5");
    g.chain("A5", "A4", ...east, "BE", ...lane, "BW", ...west, "A4W", "AW", "HS09");
    g.chain("HS09", "LU1", "LU09");
  } else {
    g.chain("W3R", "A3W");
    g.chain("W4R", "A4W");
    g.chain("W5R", "W5M", "AW");
    g.chain("AW", "A4W", ...[...west].reverse(), "BW", ...[...lane].reverse(), "BE", ...[...east].reverse(), "A4", "A5", "HS27");
    g.chain("HS27", "LU1E", "LU27");
  }
  return g;
}

/**
 * Taxiway pavement as line segments, for the renderer and radar: the edges of
 * both directions' graphs, each stretch once.
 */
export function drawableEdges(layout: AirportLayout = BASE_LAYOUT): Array<[[number, number], [number, number]]> {
  const seen = new Set<string>();
  const out: Array<[[number, number], [number, number]]> = [];
  for (const g of [layout.graphs["09"], layout.graphs["27"]]) {
    for (const e of g.allEdges()) {
      const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = g.node(e.from);
      const b = g.node(e.to);
      out.push([
        [a.x, a.y],
        [b.x, b.y],
      ]);
    }
  }
  return out;
}
