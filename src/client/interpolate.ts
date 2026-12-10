import type { AircraftSnapshot } from "@/sim/types";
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
 * Pose of an aircraft blended between the last two snapshots, so motion is
 * smooth at display refresh rate even though the worker sends 20 snapshots/s.
 * Reads store state directly: call from useFrame, not from render.
 */
export function interpolatedPose(id: string, now = performance.now()): Pose | null {
  const { snapshot, prev, receivedAt, interval } = useGame.getState();
  const cur = snapshot?.aircraft.find((a) => a.id === id);
  if (!cur) return null;
  const old: AircraftSnapshot | undefined = prev?.aircraft.find((a) => a.id === id);
  if (!old || snapshot?.paused) return cur;
  const t = Math.min(1, Math.max(0, (now - receivedAt) / interval));
  return {
    x: old.x + (cur.x - old.x) * t,
    y: old.y + (cur.y - old.y) * t,
    alt: old.alt + (cur.alt - old.alt) * t,
    heading: lerpAngle(old.heading, cur.heading, t),
    pitch: old.pitch + (cur.pitch - old.pitch) * t,
  };
}

/** Simulation (x east, y north, alt) → three.js [x, up, z]. */
export function toWorld(x: number, y: number, alt = 0): [number, number, number] {
  return [x, alt, -y];
}
