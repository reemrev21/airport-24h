/**
 * Ground support vehicles at the gates. Purely visual: the main thread derives
 * them from snapshots (turnaround task progress, pushback), the sim knows
 * nothing about them.
 *
 * Every gate has its own fleet. A vehicle waits inside the terminal podium
 * (hidden), drives out along a cubic Bézier when its task starts, parks at a
 * fixed spot around the aircraft and goes back when the task ends. Vehicles
 * parked nose-in to the fuselage back out first.
 */
import { BASE_LAYOUT, airportLayout } from "@/sim/airport";
import type { AircraftSnapshot, AircraftTypeCode, GateId, SimSnapshot, TurnaroundTask } from "@/sim/types";
import { angleDiff, endPose, poseOn, segment, type Point, type Pose2, type Segment } from "./paths";

export type VehicleKind = "Tug" | "FuelTruck" | "BeltLoader" | "BaggageTractor" | "CateringTruck" | "DeicingTruck";
export type Role = "tug" | "fuel" | "loaderFwd" | "loaderAft" | "baggage" | "catering" | "deice";
export type VehicleStatus = "idle" | "arriving" | "parked" | "attached" | "leaving";
export type { Pose2 };

export interface Vehicle {
  gate: GateId;
  role: Role;
  kind: VehicleKind;
  status: VehicleStatus;
  aircraftId: string | null;
  pose: Pose2;
  segs: Segment[];
  /** Distance travelled along segs[0], m. */
  dist: number;
  /** Recent positions, oldest first: the baggage carts follow it. */
  trail: Point[];
}

const ROLES: Array<{ role: Role; kind: VehicleKind; lane: number; reverses: boolean }> = [
  { role: "tug", kind: "Tug", lane: 0, reverses: true },
  { role: "fuel", kind: "FuelTruck", lane: 4, reverses: false },
  { role: "loaderFwd", kind: "BeltLoader", lane: -2, reverses: true },
  { role: "loaderAft", kind: "BeltLoader", lane: 2, reverses: true },
  { role: "baggage", kind: "BaggageTractor", lane: -4, reverses: false },
  { role: "catering", kind: "CateringTruck", lane: 1, reverses: true },
  { role: "deice", kind: "DeicingTruck", lane: 3, reverses: false },
];

/** Driving speeds, m/s of sim time. */
const SPEED = 7;
const REVERSE_SPEED = 2.5;

/** Baggage carts behind the tractor: distance of each cart's centre along the trail, m. */
export const CART_OFFSETS = [4.2, 8.2];

/** Airframe dimensions that decide where the vehicles park (see blender/aircraft.py). */
const GEOMETRY: Record<
  AircraftTypeCode,
  { length: number; mainS: number; noseS: number; wingS: number; radius: number; sweep: number; engineY: number }
> = {
  A320: { length: 37.6, mainS: 0.47, noseS: 0.135, wingS: 0.37, radius: 1.98, sweep: 27, engineY: 5.75 },
  B737: { length: 39.5, mainS: 0.51, noseS: 0.115, wingS: 0.4, radius: 1.88, sweep: 27, engineY: 4.9 },
  B777: { length: 73.9, mainS: 0.497, noseS: 0.075, wingS: 0.4, radius: 3.1, sweep: 31.6, engineY: 9.65 },
  B787: { length: 62.8, mainS: 0.5, noseS: 0.085, wingS: 0.41, radius: 2.88, sweep: 32.2, engineY: 9.9 },
  A380: { length: 72.7, mainS: 0.5, noseS: 0.08, wingS: 0.38, radius: 3.57, sweep: 33.5, engineY: 14.4 },
};

/**
 * Parking spot in aircraft axes: x forward of the main gear, s to starboard,
 * h relative to the aircraft heading. Everything works on the starboard side;
 * the jet bridge has the port side.
 */
export function parkingSpot(role: Role, type: AircraftTypeCode): { x: number; s: number; h: number } {
  const g = GEOMETRY[type];
  const at = (fromNose: number) => (g.mainS - fromNose) * g.length;
  switch (role) {
    case "tug": // front bumper against the nose gear, facing the aircraft
      return { x: at(g.noseS) + 3.6, s: 0, h: Math.PI };
    case "fuel": {
      // Outboard of the engine, just ahead of the wing leading edge.
      const s = g.engineY + 4.5;
      const le = at(g.wingS) - (s - g.radius) * Math.tan((g.sweep * Math.PI) / 180);
      return { x: le + 5.5, s, h: Math.PI };
    }
    case "loaderFwd": // conveyor up to the forward hold door
      return { x: at(0.28), s: g.radius + 3.8, h: Math.PI / 2 };
    case "loaderAft":
      return { x: at(0.68), s: g.radius + 3.8, h: Math.PI / 2 };
    case "baggage": // train beside the aft loader, carts trailing toward it
      return { x: at(0.68) - 11, s: g.radius + 8.5, h: Math.PI };
    case "catering": // lift body against the forward service door
      return { x: at(0.13), s: g.radius + 2.65, h: Math.PI / 2 };
    case "deice": {
      // Behind the wing, facing forward: the boom's basket reaches over the trailing edge.
      const s = g.engineY + 3;
      return { x: -(s - g.radius) * Math.tan((g.sweep * Math.PI) / 180) * 0.5 - 8, s, h: 0 };
    }
  }
}

function worldSpot(role: Role, ac: { type: AircraftTypeCode; x: number; y: number; heading: number }): Pose2 {
  const { x, s, h } = parkingSpot(role, ac.type);
  const c = Math.cos(ac.heading);
  const n = Math.sin(ac.heading);
  // Forward (c, n), starboard (n, -c).
  return { x: ac.x + c * x + n * s, y: ac.y + n * x - c * s, h: ac.heading + h };
}

/** Every gate the terminal can have: a gate sits at the same place whatever else is built. */
const ALL_GATES = airportLayout({ extraGates: true }).gates;
/** East end of the terminal podium the service doors are in. */
const PODIUM_EAST = 456;

/** Where a gate's vehicles come from and go back to: a service door in the podium. */
export function depot(gate: GateId, role: Role): Point {
  const lane = ROLES.find((r) => r.role === role)!.lane;
  return { x: Math.min(ALL_GATES[gate].x + 45, PODIUM_EAST) + lane, y: 486 };
}

// ------------------------------------------------------------------ fleet

export function createFleet(gateIds: readonly GateId[] = BASE_LAYOUT.gateIds): Vehicle[] {
  return gateIds.flatMap((gate) =>
    ROLES.map(({ role, kind }) => {
      const d = depot(gate, role);
      return {
        gate,
        role,
        kind,
        status: "idle" as const,
        aircraftId: null,
        pose: { x: d.x, y: d.y, h: -Math.PI / 2 },
        segs: [],
        dist: 0,
        trail: [],
      };
    }),
  );
}

function task(ac: AircraftSnapshot, key: TurnaroundTask["key"]): number {
  return ac.turnaround?.find((t) => t.key === key)?.progress ?? 0;
}

function busy(p: number): boolean {
  return p > 0 && p < 1;
}

/** Should this vehicle be at the aircraft parked on its gate? */
function wanted(role: Role, ac: AircraftSnapshot | undefined): boolean {
  if (!ac) return false;
  if (role === "tug") return ac.phase === "READY" || task(ac, "BOARD") > 0.6;
  if (ac.phase !== "TURNAROUND") return false;
  switch (role) {
    case "fuel":
      return busy(task(ac, "FUEL"));
    case "loaderFwd":
    case "loaderAft":
    case "baggage":
      return busy(task(ac, "BAGGAGE"));
    case "catering":
      return busy(task(ac, "CLEAN"));
    case "deice":
      return busy(task(ac, "DEICE"));
  }
}

function arrive(v: Vehicle, ac: AircraftSnapshot): void {
  const from = v.status === "idle" ? { ...depot(v.gate, v.role), h: -Math.PI / 2 } : v.pose;
  if (v.status === "idle") {
    v.pose = from;
    // Carts start lined up behind the tractor, still inside the building.
    v.trail = [];
    for (let d = 12; d >= 0; d -= 0.5) v.trail.push({ x: from.x, y: from.y + d });
  }
  v.aircraftId = ac.id;
  v.status = "arriving";
  v.segs = [segment(from, worldSpot(v.role, ac), false, SPEED)];
  v.dist = 0;
}

function leave(v: Vehicle): void {
  const home = depot(v.gate, v.role);
  const exit = { ...home, h: Math.PI / 2 };
  const reverses = ROLES.find((r) => r.role === v.role)!.reverses;
  v.segs = [];
  let from = v.pose;
  if (reverses) {
    // Back away from the aircraft, swinging round toward the depot.
    const c = Math.cos(from.h);
    const s = Math.sin(from.h);
    const bx = from.x - c * 10;
    const by = from.y - s * 10;
    const turn = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, angleDiff(Math.atan2(home.y - by, home.x - bx), from.h)));
    const h = from.h + turn;
    const backed = { x: bx - Math.cos(h) * 5, y: by - Math.sin(h) * 5, h };
    v.segs.push(segment(from, backed, true, REVERSE_SPEED));
    from = backed;
  }
  v.segs.push(segment(from, exit, false, SPEED));
  v.status = "leaving";
  v.dist = 0;
}

/**
 * Advances every vehicle by `dt` seconds of sim time. `livePose` gives the
 * interpolated pose of an aircraft (the tug rides along during pushback).
 */
export function updateFleet(
  fleet: Vehicle[],
  snapshot: SimSnapshot,
  dt: number,
  livePose: (id: string) => { x: number; y: number; heading: number } | null,
): void {
  const atGate = new Map<GateId, AircraftSnapshot>();
  for (const a of snapshot.aircraft) {
    if (a.gate && (a.phase === "TURNAROUND" || a.phase === "READY")) atGate.set(a.gate, a);
  }

  for (const v of fleet) {
    const ac = atGate.get(v.gate);
    const tracked = v.aircraftId ? snapshot.aircraft.find((a) => a.id === v.aircraftId) : undefined;

    if (v.role === "tug" && tracked?.phase === "PUSHBACK" && (v.status === "arriving" || v.status === "parked")) {
      v.status = "attached";
      v.segs = [];
    }
    if (v.status === "attached") {
      const pose = tracked?.phase === "PUSHBACK" ? livePose(tracked.id) : null;
      if (pose && tracked) {
        v.pose = worldSpot(v.role, { type: tracked.type, ...pose });
        continue;
      }
      leave(v);
    }

    const want = wanted(v.role, ac);
    if (want && ac && (v.status === "idle" || v.status === "leaving")) arrive(v, ac);
    else if (!want && (v.status === "arriving" || v.status === "parked")) leave(v);

    advance(v, dt);
  }
}

function advance(v: Vehicle, dt: number): void {
  let seg = v.segs[0];
  if (!seg) return;
  v.dist += seg.speed * dt;
  while (seg && v.dist >= seg.length) {
    const done = seg;
    v.segs.shift();
    seg = v.segs[0];
    v.dist = seg ? (v.dist - done.length) * (seg.speed / done.speed) : 0;
    if (!seg) {
      v.pose = endPose(done, v.pose.h);
      if (v.status === "arriving") v.status = "parked";
      else if (v.status === "leaving") {
        v.status = "idle";
        v.aircraftId = null;
      }
    }
  }
  if (seg) v.pose = poseOn(seg, v.dist, v.pose.h);
  if (v.role === "baggage") {
    const last = v.trail[v.trail.length - 1];
    if (!last || Math.hypot(v.pose.x - last.x, v.pose.y - last.y) > 0.3) {
      v.trail.push({ x: v.pose.x, y: v.pose.y });
      if (v.trail.length > 120) v.trail.shift();
    }
  }
}

/** Pose of a point `back` metres behind the vehicle along its trail. */
export function trailPose(v: Vehicle, back: number): Pose2 {
  let ahead: Point = v.pose;
  let left = back;
  for (let i = v.trail.length - 1; i >= 0; i--) {
    const p = v.trail[i]!;
    const d = Math.hypot(ahead.x - p.x, ahead.y - p.y);
    if (d >= left && d > 1e-6) {
      const t = left / d;
      return { x: ahead.x + (p.x - ahead.x) * t, y: ahead.y + (p.y - ahead.y) * t, h: Math.atan2(ahead.y - p.y, ahead.x - p.x) };
    }
    left -= d;
    if (d > 1e-6) ahead = p;
  }
  return { x: ahead.x - Math.cos(v.pose.h) * left, y: ahead.y - Math.sin(v.pose.h) * left, h: v.pose.h };
}
