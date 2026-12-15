import { describe, expect, it } from "vitest";
import { arrive, createPlayback, playhead, type Playback } from "./playback";

const STEP = 0.1;

/**
 * The worker's stream: a timer firing about every 50 ms that advances a
 * fixed-step simulation by the real time elapsed. Returns [arrival ms, sim time].
 */
function stream(scale: number, spread: number, seconds = 12): [number, number][] {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: [number, number][] = [];
  let now = 0;
  let time = 0;
  let accumulator = 0;
  while (now < seconds * 1000) {
    const gap = 50 + (random() - 0.5) * spread;
    now += gap;
    accumulator += (gap / 1000) * scale;
    while (accumulator >= STEP) {
      time += STEP;
      accumulator -= STEP;
    }
    out.push([now, time]);
  }
  return out;
}

/** Playhead advance per 60 fps frame, as a fraction of the ideal advance. */
function frames(snapshots: [number, number][], scale: number, from = 3000): number[] {
  let p: Playback = createPlayback();
  let next = 0;
  let last: number | null = null;
  const out: number[] = [];
  const dt = 1000 / 60;
  for (let now = 0; now < snapshots[snapshots.length - 1]![0]; now += dt) {
    while (next < snapshots.length && snapshots[next]![0] <= now) {
      p = arrive(p, snapshots[next]![0], snapshots[next]![1], scale, STEP);
      next++;
    }
    if (p.newest < 0) continue;
    const at = playhead(p, now);
    expect(at).toBeLessThanOrEqual(p.newest);
    if (last !== null) {
      expect(at).toBeGreaterThanOrEqual(last);
      if (now > from) out.push((at - last) / ((dt / 1000) * scale));
    }
    last = at;
  }
  return out;
}

describe("playback", () => {
  for (const scale of [1, 2, 4, 8]) {
    it(`advances evenly at ×${scale} although snapshots arrive unevenly`, () => {
      const f = frames(stream(scale, 30), scale);
      // No stalls and no jumps: every frame moves close to the ideal amount.
      expect(Math.min(...f)).toBeGreaterThan(0.7);
      expect(Math.max(...f)).toBeLessThan(1.3);
    });
  }

  it("is steady on a steady stream, where every other snapshot is a repeat", () => {
    const f = frames(stream(1, 0), 1);
    expect(Math.min(...f)).toBeGreaterThan(0.97);
    expect(Math.max(...f)).toBeLessThan(1.03);
  });

  it("stays within reach of the newest snapshot", () => {
    const snapshots = stream(1, 30);
    let p = createPlayback();
    for (const [now, time] of snapshots) p = arrive(p, now, time, 1, STEP);
    const [now, time] = snapshots[snapshots.length - 1]!;
    expect(time - playhead(p, now)).toBeLessThan(0.4);
  });

  it("starts over when a new session's clock begins again", () => {
    let p = createPlayback();
    for (const [now, time] of stream(1, 10, 3)) p = arrive(p, now, time, 1, STEP);
    p = arrive(p, 5000, 0.1, 1, STEP);
    expect(playhead(p, 5000)).toBeLessThanOrEqual(0.1);
  });
});
