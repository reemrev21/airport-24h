/**
 * People working the stands. Purely visual, like the vehicles they work
 * around (client/groundService): the main thread derives them from snapshots.
 *
 * Every gate has a marshaller who waves the arrival in, two wing walkers for
 * the pushback, a dispatcher who keeps an eye on the turnaround, and the
 * crews that come with the fuel truck and the baggage train. Those on foot
 * walk out of the terminal podium and back; the others step out of their
 * vehicle once it has parked and are gone when it drives off.
 */
import { BASE_LAYOUT, airportLayout } from "@/sim/airport";
import type { AircraftSnapshot, AircraftTypeCode, GateId, SimSnapshot } from "@/sim/types";
import { AIRFRAME } from "./airframe";
import { depot, parkingSpot, type Role as VehicleRole, type Vehicle } from "./groundService";
import type { Point } from "./paths";

export type CrewRole = "marshal" | "wingPort" | "wingStarboard" | "dispatch" | "fuel" | "bagFwd" | "bagAft";
/** What the figure is doing: the scene poses its arms and legs from this. */
export type CrewAction = "walk" | "carry" | "stand" | "wave" | "stop" | "work";

export interface Worker {
  gate: GateId;
  role: CrewRole;
  /** Hi-vis colour: 0 yellow, 1 orange. */
  vest: 0 | 1;
  shown: boolean;
  x: number;
  y: number;
  h: number;
  action: CrewAction;
  /** Distance walked, m: drives the stride. */
  stride: number;
  /** Seconds spent at the current spot. */
  dwell: number;
  /** Which end of a back-and-forth the worker is heading for. */
  leg: 0 | 1;
  /** Seconds the marshaller still holds the stop signal. */
  linger: number;
}

const ROLES: Array<{ role: CrewRole; vest: 0 | 1 }> = [
  { role: "marshal", vest: 1 },
  { role: "wingPort", vest: 0 },
  { role: "wingStarboard", vest: 0 },
  { role: "dispatch", vest: 1 },
  { role: "fuel", vest: 0 },
  { role: "bagFwd", vest: 0 },
  { role: "bagAft", vest: 0 },
];

/** Walking and hurrying, m/s of sim time. */
const WALK = 1.5;
const HURRY = 3;
/** The marshaller comes out once the arrival is this close to its stand, m. */
const MARSHAL_RANGE = 260;
const STOP_SIGNAL = 6;

const ALL_GATES = airportLayout({ extraGates: true }).gates;

/** A spot to be at, the way to face there and what to do there. */
interface Duty {
  x: number;
  y: number;
  h: number;
  action: CrewAction;
  /** Carrying something on the way there. */
  loaded?: boolean;
  hurry?: boolean;
}

type Ref = { type: AircraftTypeCode; x: number; y: number; heading: number };

/** A point in aircraft axes (x forward of the main gear, s to starboard) on the ground. */
function beside(ac: Ref, x: number, s: number): Point {
  const c = Math.cos(ac.heading);
  const n = Math.sin(ac.heading);
  return { x: ac.x + c * x + n * s, y: ac.y + n * x - c * s };
}

/** Where a worker on foot comes out of the podium. */
export function crewDoor(gate: GateId, role: CrewRole): Point {
  const d = depot(gate, "tug");
  const i = ROLES.findIndex((r) => r.role === role);
  return { x: d.x - 8 - i * 0.9, y: d.y };
}

export function createCrew(gateIds: readonly GateId[] = BASE_LAYOUT.gateIds): Worker[] {
  return gateIds.flatMap((gate) =>
    ROLES.map(({ role, vest }) => {
      const d = crewDoor(gate, role);
      return { gate, role, vest, shown: false, x: d.x, y: d.y, h: -Math.PI / 2, action: "stand" as const, stride: 0, dwell: 0, leg: 0 as const, linger: 0 };
    }),
  );
}

function nose(type: AircraftTypeCode): number {
  const g = AIRFRAME[type];
  return g.mainS * g.length;
}

/** Just outside a wingtip, level with it. */
function wingtip(type: AircraftTypeCode, side: 1 | -1): { x: number; s: number } {
  const g = AIRFRAME[type];
  const half = 0.47 * g.length;
  const root = (g.mainS - g.wingS) * g.length;
  return { x: root - (half - g.radius) * Math.tan((g.sweep * Math.PI) / 180) - 2, s: side * (half + 2.5) };
}

function parked(fleet: readonly Vehicle[], gate: GateId, role: VehicleRole): Vehicle | undefined {
  return fleet.find((v) => v.gate === gate && v.role === role && v.status === "parked");
}

/** What the worker should be doing now; null sends them home. */
function duty(
  w: Worker,
  dt: number,
  parkedAc: AircraftSnapshot | undefined,
  inbound: AircraftSnapshot | undefined,
  pushing: Ref | null,
  fleet: readonly Vehicle[],
): Duty | null {
  const gate = ALL_GATES[w.gate];
  switch (w.role) {
    case "marshal": {
      // Stands on the centreline ahead of where the nose will stop.
      const spot = { x: gate.x, y: gate.y + nose(inbound?.type ?? parkedAc?.type ?? "A320") + 11 };
      if (inbound) {
        w.linger = STOP_SIGNAL;
        return { ...spot, h: -Math.PI / 2, action: "wave", hurry: true };
      }
      if (w.linger > 0 && parkedAc) {
        w.linger -= dt;
        return { ...spot, h: -Math.PI / 2, action: "stop" };
      }
      w.linger = 0;
      return null;
    }
    case "wingPort":
    case "wingStarboard": {
      const side = w.role === "wingPort" ? -1 : 1;
      const ac = pushing ?? (parkedAc?.phase === "READY" ? parkedAc : null);
      if (!ac) return null;
      const tip = wingtip(ac.type, side);
      // Watching the wingtip, back to the aircraft's tail-first travel.
      return { ...beside(ac, tip.x, tip.s), h: ac.heading + Math.PI, action: pushing ? "walk" : "stand", hurry: !!pushing };
    }
    case "dispatch": {
      if (parkedAc?.phase !== "TURNAROUND") return null;
      // Paces between the nose gear and the forward hold.
      const g = AIRFRAME[parkedAc.type];
      const at = w.leg === 0 ? beside(parkedAc, nose(parkedAc.type) - g.noseS * g.length + 2, g.radius + 2.2) : beside(parkedAc, nose(parkedAc.type) - 0.33 * g.length, g.radius + 7.5);
      if (w.dwell > 9) {
        w.leg = w.leg === 0 ? 1 : 0;
        w.dwell = 0;
      }
      return { ...at, h: parkedAc.heading + Math.PI / 2, action: "stand" };
    }
    case "fuel": {
      const truck = parked(fleet, w.gate, "fuel");
      if (!truck || !parkedAc) return null;
      // At the wing's fuelling panel, hose side of the truck.
      const spot = parkingSpot("fuel", parkedAc.type);
      return { ...beside(parkedAc, spot.x - 4.5, spot.s - 2.4), h: parkedAc.heading + Math.PI / 2, action: "work" };
    }
    case "bagFwd":
    case "bagAft": {
      const tractor = parked(fleet, w.gate, "baggage");
      const loader = parked(fleet, w.gate, w.role === "bagFwd" ? "loaderFwd" : "loaderAft");
      if (!tractor || !loader || !parkedAc) return null;
      // Between the carts and the foot of the belt, a bag at a time.
      const cart = parkingSpot("baggage", parkedAc.type);
      const belt = parkingSpot(w.role === "bagFwd" ? "loaderFwd" : "loaderAft", parkedAc.type);
      // The carts trail the tractor toward the nose: one handler works each.
      const ends = [beside(parkedAc, cart.x + (w.role === "bagFwd" ? 8.2 : 4.2), cart.s - 1.7), beside(parkedAc, belt.x + 0.9, belt.s + 4.2)] as const;
      if (w.dwell > 2.5) {
        w.leg = w.leg === 0 ? 1 : 0;
        w.dwell = 0;
      }
      const to = ends[w.leg];
      return { ...to, h: parkedAc.heading + (w.leg === 0 ? -Math.PI / 2 : Math.PI / 2), action: "work", loaded: w.leg === 1 };
    }
  }
}

/** Those who arrive with a vehicle rather than on foot, and the vehicle they step out of. */
const RIDES: Partial<Record<CrewRole, VehicleRole>> = { fuel: "fuel", bagFwd: "baggage", bagAft: "baggage" };

/**
 * Advances every worker by `dt` seconds of sim time. `fleet` is the gate
 * vehicles as groundService left them this frame; `livePose` gives the
 * interpolated pose of an aircraft (the wing walkers keep up with a pushback).
 */
export function updateCrew(
  crew: Worker[],
  fleet: readonly Vehicle[],
  snapshot: SimSnapshot,
  dt: number,
  livePose: (id: string) => { x: number; y: number; heading: number } | null,
): void {
  const atGate = new Map<GateId, AircraftSnapshot>();
  const inbound = new Map<GateId, AircraftSnapshot>();
  const pushing = new Map<GateId, Ref>();
  for (const a of snapshot.aircraft) {
    if (!a.gate) continue;
    const gate = ALL_GATES[a.gate];
    if (a.phase === "TURNAROUND" || a.phase === "READY") atGate.set(a.gate, a);
    else if (a.phase === "TAXI_IN" && Math.hypot(a.x - gate.x, a.y - gate.y) < MARSHAL_RANGE) inbound.set(a.gate, a);
    else if (a.phase === "PUSHBACK") pushing.set(a.gate, { type: a.type, ...(livePose(a.id) ?? a) });
  }

  for (const w of crew) {
    const d = duty(w, dt, atGate.get(w.gate), inbound.get(w.gate), pushing.get(w.gate) ?? null, fleet);
    const ride = RIDES[w.role];

    if (!d && !w.shown) continue;
    if (d && !w.shown) {
      const from = ride ? fleet.find((v) => v.gate === w.gate && v.role === ride)!.pose : crewDoor(w.gate, w.role);
      w.shown = true;
      w.x = from.x;
      w.y = from.y;
      w.dwell = 0;
      w.leg = 0;
    }
    if (!d && ride) {
      // Back aboard: the vehicle is already pulling away.
      w.shown = false;
      continue;
    }

    const home = crewDoor(w.gate, w.role);
    const to = d ?? home;
    const dx = to.x - w.x;
    const dy = to.y - w.y;
    const left = Math.hypot(dx, dy);
    const step = (d?.hurry && left > 4 ? HURRY : WALK) * dt;
    if (left > Math.max(step, 0.05)) {
      w.x += (dx / left) * step;
      w.y += (dy / left) * step;
      w.h = Math.atan2(dy, dx);
      w.stride += step;
      w.action = d?.loaded ? "carry" : "walk";
      w.dwell = 0;
    } else if (d) {
      w.x = to.x;
      w.y = to.y;
      w.h = d.h;
      // Keeping station beside a moving wingtip is still walking.
      if (d.action === "walk") w.stride += step;
      w.action = d.action;
      w.dwell += dt;
    } else {
      w.shown = false;
      w.x = home.x;
      w.y = home.y;
    }
  }
}
