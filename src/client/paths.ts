/**
 * Smooth vehicle paths on the ground: cubic Béziers between two poses, with
 * an arc-length table so a vehicle can move along one at a steady speed.
 */

export interface Point {
  x: number;
  y: number;
}

/** Ground position (sim axes) and heading (rad, 0 = east, CCW). */
export interface Pose2 {
  x: number;
  y: number;
  h: number;
}

export interface Segment {
  p: [Point, Point, Point, Point];
  reverse: boolean;
  speed: number;
  /** Cumulative arc length at each of the SAMPLES+1 sample points. */
  table: number[];
  length: number;
}

const SAMPLES = 24;

function bezier(p: Segment["p"], t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x, y: a * p[0].y + b * p[1].y + c * p[2].y + d * p[3].y };
}

function tangent(p: Segment["p"], t: number): Point {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p[1].x - p[0].x) + 6 * u * t * (p[2].x - p[1].x) + 3 * t * t * (p[3].x - p[2].x),
    y: 3 * u * u * (p[1].y - p[0].y) + 6 * u * t * (p[2].y - p[1].y) + 3 * t * t * (p[3].y - p[2].y),
  };
}

/** Path from one pose to another, driving forward or (reverse) backing up. */
export function segment(from: Pose2, to: Pose2, reverse: boolean, speed: number): Segment {
  const sign = reverse ? -1 : 1;
  const k = Math.max(4, 0.4 * Math.hypot(to.x - from.x, to.y - from.y));
  const p: Segment["p"] = [
    { x: from.x, y: from.y },
    { x: from.x + sign * Math.cos(from.h) * k, y: from.y + sign * Math.sin(from.h) * k },
    { x: to.x - sign * Math.cos(to.h) * k, y: to.y - sign * Math.sin(to.h) * k },
    { x: to.x, y: to.y },
  ];
  const table = [0];
  let prev = p[0];
  for (let i = 1; i <= SAMPLES; i++) {
    const q = bezier(p, i / SAMPLES);
    table.push(table[i - 1]! + Math.hypot(q.x - prev.x, q.y - prev.y));
    prev = q;
  }
  return { p, reverse, speed, table, length: table[SAMPLES]! };
}

export function poseOn(seg: Segment, dist: number, fallback: number): Pose2 {
  const { table } = seg;
  let i = 1;
  while (i < SAMPLES && table[i]! < dist) i++;
  const lo = table[i - 1]!;
  const span = table[i]! - lo;
  const t = (i - 1 + (span > 1e-6 ? (dist - lo) / span : 0)) / SAMPLES;
  const at = bezier(seg.p, Math.min(1, Math.max(0, t)));
  const d = tangent(seg.p, t);
  const h = Math.hypot(d.x, d.y) > 1e-6 ? Math.atan2(d.y, d.x) + (seg.reverse ? Math.PI : 0) : fallback;
  return { x: at.x, y: at.y, h };
}

/** Pose at the very end of a segment, on its end heading rather than the last tangent. */
export function endPose(seg: Segment, fallback: number): Pose2 {
  const pose = poseOn(seg, seg.length, fallback);
  if (!seg.reverse) pose.h = Math.atan2(seg.p[3].y - seg.p[2].y, seg.p[3].x - seg.p[2].x);
  return pose;
}

/** Path along several poses in turn, all driven forward. */
export function route(from: Pose2, via: Pose2[], speed: number): Segment[] {
  const out: Segment[] = [];
  let at = from;
  for (const to of via) {
    out.push(segment(at, to, false, speed));
    at = to;
  }
  return out;
}

export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
