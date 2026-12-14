/**
 * Airframe dimensions from the Blender generator (blender/aircraft.py), for
 * effects that sit on the model: where the vehicles park, where the lights,
 * engines and wheels are.
 *
 * Model axes (three.js, as exported): x forward with 0 at the main gear, y up
 * from the ground, z to starboard (the port wing is at −z).
 */
import type { AircraftTypeCode } from "@/sim/types";

export interface Airframe {
  length: number;
  /** Stations as fractions of the length from the nose: main gear, nose gear, wing root leading edge. */
  mainS: number;
  noseS: number;
  wingS: number;
  /** Fuselage radius, and its height scale (the A380's double deck). */
  radius: number;
  height: number;
  /** Fuselage belly above the ground. */
  clearance: number;
  /** Leading-edge sweep and dihedral, degrees; wing root height in fuselage radii. */
  sweep: number;
  dihedral: number;
  wingZ: number;
  /** Spanwise position of the (inner) engines, and of every engine. */
  engineY: number;
  engines: number[];
  engineLength: number;
  engineRadius: number;
  /** Nacelle lip ahead of the wing leading edge, and its drop below it. */
  engineForward: number;
  engineDrop: number;
  /** Main gear track. */
  track: number;
}

export const AIRFRAME: Record<AircraftTypeCode, Airframe> = {
  A320: {
    length: 37.6, mainS: 0.47, noseS: 0.135, wingS: 0.37, radius: 1.98, height: 1, clearance: 1.75,
    sweep: 27, dihedral: 5.5, wingZ: -0.55,
    engineY: 5.75, engines: [5.75], engineLength: 4.4, engineRadius: 1.05, engineForward: 2.3, engineDrop: 0.25,
    track: 7.6,
  },
  B737: {
    length: 39.5, mainS: 0.51, noseS: 0.115, wingS: 0.4, radius: 1.88, height: 1, clearance: 1.25,
    sweep: 27, dihedral: 6, wingZ: -0.55,
    engineY: 4.9, engines: [4.9], engineLength: 4.2, engineRadius: 1.0, engineForward: 2.6, engineDrop: 0,
    track: 5.72,
  },
  B777: {
    length: 73.9, mainS: 0.497, noseS: 0.075, wingS: 0.4, radius: 3.1, height: 1, clearance: 2.4,
    sweep: 31.6, dihedral: 6, wingZ: -0.55,
    engineY: 9.65, engines: [9.65], engineLength: 7.3, engineRadius: 1.75, engineForward: 3.6, engineDrop: 0.3,
    track: 10.97,
  },
  B787: {
    length: 62.8, mainS: 0.5, noseS: 0.085, wingS: 0.41, radius: 2.88, height: 1, clearance: 2.1,
    sweep: 32.2, dihedral: 7.5, wingZ: -0.55,
    engineY: 9.9, engines: [9.9], engineLength: 7.0, engineRadius: 1.62, engineForward: 3.4, engineDrop: 0.35,
    track: 9.8,
  },
  A380: {
    length: 72.7, mainS: 0.5, noseS: 0.08, wingS: 0.38, radius: 3.57, height: 1.18, clearance: 1.9,
    sweep: 33.5, dihedral: 5.6, wingZ: -0.62,
    engineY: 14.4, engines: [14.4, 25.6], engineLength: 6.4, engineRadius: 1.62, engineForward: 3.6, engineDrop: 0.25,
    track: 12.5,
  },
};

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distance forward of the main gear of a station `fraction` of the length back from the nose. */
export function stationX(a: Airframe, fraction: number): number {
  return (a.mainS - fraction) * a.length;
}

/** Wing leading edge at spanwise position `s`, in model axes (x forward, y up). */
export function wingLeadingEdge(a: Airframe, s: number): { x: number; y: number } {
  const centre = a.radius * a.height + a.clearance;
  return {
    x: stationX(a, a.wingS) - s * Math.tan(rad(a.sweep)),
    y: centre + a.wingZ * a.radius + s * Math.tan(rad(a.dihedral)),
  };
}

/** A point in model axes: x forward, y up, z to starboard. */
export type Local = [number, number, number];

/** Exhaust nozzle centre of every engine (both sides), model axes. */
export function engineExhausts(type: AircraftTypeCode): Local[] {
  const a = AIRFRAME[type];
  const out: Local[] = [];
  for (const s of a.engines) {
    const le = wingLeadingEdge(a, s);
    const front = le.x + a.engineForward;
    const axis = le.y - 0.3 - a.engineDrop - a.engineRadius;
    // The nacelle runs aft from its lip; the hot jet leaves about one length back.
    const x = front - a.engineLength;
    out.push([x, axis, s], [x, axis, -s]);
  }
  return out;
}

/** Landing lights in the wing roots (both sides) and the taxi light on the nose gear leg. */
export function lightSpots(type: AircraftTypeCode): { landing: Local[]; taxi: Local } {
  const a = AIRFRAME[type];
  const s = a.radius + 1.6;
  const le = wingLeadingEdge(a, s);
  return {
    landing: [
      [le.x - 0.4, le.y - 0.35, s],
      [le.x - 0.4, le.y - 0.35, -s],
    ],
    taxi: [stationX(a, a.noseS) + 0.4, 1.7 + 0.08 * a.radius, 0],
  };
}

/** Contact patches of the two main gear legs (outer bogies), model axes. */
export function mainWheels(type: AircraftTypeCode): Local[] {
  const half = AIRFRAME[type].track / 2;
  return [
    [0, 0.2, half],
    [0, 0.2, -half],
  ];
}
