import type { AircraftSnapshot } from "@/sim/types";
import { playhead } from "./playback";
import { useGame } from "./store";

export interface Pose {
  x: number;
  y: number;
  alt: number;
  heading: number;
  pitch: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

/**
 * Pose of an aircraft blended between recent snapshots at the steady playhead
 * (see playback.ts), so motion is even at display refresh rate although the
 * worker's 20 snapshots/s never arrive exactly on time.
 * Reads store state directly: call from useFrame, not from render.
 */
export function interpolatedPose(id: string, now = performance.now()): Pose | null {
  const { snapshot, history, playback } = useGame.getState();
  const cur = snapshot?.aircraft.find((a) => a.id === id);
  if (!cur) return null;
  if (snapshot?.paused || history.length < 2) return cur;
  const at = playhead(playback, now);
  // The pair of snapshots on either side of the playhead.
  let k = history.length - 2;
  while (k > 0 && history[k]!.time > at) k--;
  const span = history[k + 1]!.time - history[k]!.time;
  const t = span > 0 ? Math.min(1, Math.max(0, (at - history[k]!.time) / span)) : 1;
  const to = history[k + 1]!.aircraft.find((a) => a.id === id);
  const from: AircraftSnapshot | undefined = history[k]!.aircraft.find((a) => a.id === id);
  // Just spawned: wait at the first place it was seen.
  if (!to) return cur;
  if (!from) return to;
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    alt: from.alt + (to.alt - from.alt) * t,
    heading: lerpAngle(from.heading, to.heading, t),
    pitch: from.pitch + (to.pitch - from.pitch) * t,
  };
}

/** Simulation (x east, y north, alt) → three.js [x, up, z]. */
export function toWorld(x: number, y: number, alt = 0): [number, number, number] {
  return [x, alt, -y];
}
