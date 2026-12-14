/**
 * Airfield furniture: where the signs, PAPI, windsocks and navigation aids
 * stand, and the small rules that drive them. Sim coordinates (x east,
 * y north, metres); AirfieldDetails draws them.
 *
 * Taxiway names: parallel taxiway A, apron lane B, and the connectors between
 * the runway and A numbered west to east, A1 (the 09 holding point) … A6
 * (the 27 holding point).
 */
import { GLIDE_SLOPE } from "@/sim/constants";
import { RUNWAY } from "@/sim/airport";
import type { RunwayId } from "@/sim/types";

/** One panel of a sign, in standard airfield colours. */
export interface SignPart {
  /** mandatory: white on red; location: yellow on black; direction: black on yellow; distance: white on black. */
  kind: "mandatory" | "location" | "direction" | "distance";
  text: string;
}

export interface Sign {
  x: number;
  y: number;
  /** Unit vector the front face looks along (toward the traffic that reads it). */
  face: [number, number];
  front: SignPart[];
  /** Empty: a blank back. */
  back: SignPart[];
  /** Panel height, m. */
  height: number;
}

const FT_1000 = 304.8;
const RUNWAY_HALF = RUNWAY.width / 2;

/**
 * Distance-remaining markers along the south edge, one per 1000 ft, the odd
 * remainder split between the two ends. The west-facing side is read by 09
 * traffic and counts down to the east end; the other side counts the other way.
 */
export function distanceMarkers(): Sign[] {
  const length = RUNWAY.endX - RUNWAY.thresholdX;
  const count = Math.floor(length / FT_1000);
  const margin = (length - count * FT_1000) / 2;
  const out: Sign[] = [];
  for (let k = 1; k < count; k++) {
    out.push({
      x: RUNWAY.thresholdX + margin + k * FT_1000,
      y: -(RUNWAY_HALF + 18),
      face: [-1, 0],
      front: [{ kind: "distance", text: String(count - k) }],
      back: [{ kind: "distance", text: String(k) }],
      height: 1.2,
    });
  }
  return out;
}

/** Holding-position signs either side of A1 and A6, facing traffic coming down to the runway. */
function holdSigns(): Sign[] {
  const out: Sign[] = [];
  for (const [x, runway, taxiway] of [
    [RUNWAY.thresholdX, "09-27", "A1"],
    [RUNWAY.endX, "27-09", "A6"],
  ] as const) {
    // Heading south to the runway, east is on the left; the location sign stands outboard.
    const location: SignPart = { kind: "location", text: taxiway };
    const hold: SignPart = { kind: "mandatory", text: runway };
    out.push({ x: x + 19, y: 87, face: [0, 1], front: [location, hold], back: [], height: 1 });
    out.push({ x: x - 19, y: 87, face: [0, 1], front: [hold, location], back: [], height: 1 });
  }
  return out;
}

/** Exit signs on the north edge, ahead of each exit for the landing direction that uses it. */
function exitSigns(): Sign[] {
  const out: Sign[] = [];
  // 09 lands eastbound: exits to the north are forward-left.
  for (const [x, name] of [
    [350, "A4"],
    [750, "A5"],
    [1180, "A6"],
  ] as const) {
    out.push({ x: x - 75, y: RUNWAY_HALF + 14, face: [-1, 0], front: [{ kind: "direction", text: `↖${name}` }], back: [], height: 1 });
  }
  // 27 lands westbound: the same exits mirrored are forward-right.
  for (const [x, name] of [
    [-350, "A3"],
    [-750, "A2"],
    [-1180, "A1"],
  ] as const) {
    out.push({ x: x + 75, y: RUNWAY_HALF + 14, face: [1, 0], front: [{ kind: "direction", text: `${name}↗` }], back: [], height: 1 });
  }
  return out;
}

export const SIGNS: readonly Sign[] = [...holdSigns(), ...exitSigns(), ...distanceMarkers()];

/** PAPI settings, degrees, outer unit first (the inner unit, nearest the runway, is set highest). */
export const PAPI_ANGLES = [2.5, 2.83, 3.17, 3.5] as const;

/** Which PAPI units show white to a viewer at `elevation` degrees: on the 3° path, two white and two red. */
export function papiWhite(elevation: number): boolean[] {
  return PAPI_ANGLES.map((a) => elevation >= a);
}

export interface PapiUnit {
  x: number;
  y: number;
  /** Unit vector toward the approach. */
  face: [number, number];
}

/**
 * The four PAPI units for a landing direction: abeam the touchdown point
 * (where the sim's glide path meets the runway), on the pilot's left,
 * outer unit first.
 */
export function papiUnits(runway: RunwayId): PapiUnit[] {
  const dir = runway === "09" ? 1 : -1;
  const x = dir * RUNWAY.touchdownX;
  // Left of the landing direction: north for eastbound 09, south for 27.
  return [3, 2, 1, 0].map((i) => ({ x, y: dir * (RUNWAY_HALF + 15 + i * 9), face: [-dir, 0] }));
}

/**
 * Elevation angle (degrees) at which a viewer at sim (x, y) and height `alt`
 * sees a PAPI unit, or null from behind it, where its lights don't show.
 */
export function papiElevation(unit: PapiUnit, x: number, y: number, alt: number): number | null {
  const dx = x - unit.x;
  const dy = y - unit.y;
  if (dx * unit.face[0] + dy * unit.face[1] <= 0) return null;
  return (Math.atan2(alt - PAPI_HEIGHT, Math.hypot(dx, dy)) * 180) / Math.PI;
}

/** Height of the PAPI lenses above the ground, m. */
export const PAPI_HEIGHT = 0.6;

/** The sim's glide path, degrees: PAPI on-path angle. */
export const GLIDE_PATH_DEG = (GLIDE_SLOPE * 180) / Math.PI;

/** Wind speed (kt) at which a windsock flies straight out. */
export const WINDSOCK_FULL_KT = 15;

/**
 * Windsock attitude: `heading` is the downwind direction as a three.js
 * y-rotation of the sock's +x axis, `droop` how far the tip hangs below
 * horizontal (radians), from 75° in calm to 0 at 15 kt.
 */
export function windsockPose(windFrom: number, windSpeed: number): { heading: number; droop: number } {
  const from = (windFrom * Math.PI) / 180;
  // Downwind in three.js x/z: (−sin, +cos); rotation.y = a turns +x to (cos a, −sin a).
  const dx = -Math.sin(from);
  const dz = Math.cos(from);
  const extension = Math.min(1, Math.max(0, windSpeed / WINDSOCK_FULL_KT));
  return { heading: Math.atan2(-dz, dx), droop: (1 - extension) * ((75 * Math.PI) / 180) };
}

/** Windsocks south of each threshold, where pilots on final can see them. */
export const WINDSOCKS: ReadonlyArray<[number, number]> = [
  [RUNWAY.thresholdX + 140, -(RUNWAY_HALF + 50)],
  [RUNWAY.endX - 140, -(RUNWAY_HALF + 50)],
];

/** Localizer arrays beyond each stop end (between approach light bars), and their shelters. */
export const LOCALIZERS: ReadonlyArray<{ x: number; runway: RunwayId }> = [
  { x: RUNWAY.endX + 345, runway: "09" },
  { x: RUNWAY.thresholdX - 345, runway: "27" },
];

/** Glide-slope masts abeam each touchdown point, south of the runway. */
export const GLIDE_SLOPES: ReadonlyArray<[number, number]> = [
  [RUNWAY.touchdownX, -(RUNWAY_HALF + 100)],
  [-RUNWAY.touchdownX, -(RUNWAY_HALF + 100)],
];

/** Airport surveillance radar, south-west of the field. */
export const RADAR = { x: -520, y: -270, height: 28, rpm: 12 } as const;
