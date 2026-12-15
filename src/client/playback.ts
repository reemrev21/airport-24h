/**
 * A steady playhead, in simulation time, over the snapshot stream.
 *
 * The simulation moves in fixed steps and snapshots are sent on a timer, so
 * they neither arrive evenly nor carry evenly spaced times: at ×1 every other
 * snapshot repeats the one before. Blending from one arrival to the next
 * therefore makes motion stall and jump. The playhead instead runs at the
 * simulation's own speed a little behind the newest snapshot, and only speeds
 * up or slows down slightly to stay there; poses are read off the snapshots on
 * either side of it.
 */
export interface Playback {
  /** Simulation time of the newest snapshot; -1 before the first. */
  newest: number;
  /** Playhead (simulation seconds) at `anchorAt` (ms). */
  anchor: number;
  anchorAt: number;
  /** Simulation seconds per millisecond. */
  rate: number;
}

/** Snapshots with distinct times kept for the playhead to read between. */
export const PLAYBACK_HISTORY = 6;
/** Real time the playhead keeps in hand for a late snapshot, ms. */
const SLACK_MS = 80;

export function createPlayback(): Playback {
  return { newest: -1, anchor: 0, anchorAt: 0, rate: 0 };
}

/** Simulation time to show at `now`; never past the newest snapshot. */
export function playhead(p: Playback, now: number): number {
  if (p.newest < 0) return 0;
  return Math.min(p.newest, p.anchor + (now - p.anchorAt) * p.rate);
}

/**
 * A snapshot for simulation time `time` arrived at `now`, with the simulation
 * running at `scale` × real time in steps of `step` seconds.
 */
export function arrive(p: Playback, now: number, time: number, scale: number, step: number): Playback {
  if (time === p.newest) return p; // nothing new: keep running as before
  const nominal = scale / 1000;
  const lag = step + nominal * SLACK_MS;
  const at = playhead(p, now);
  const error = time - lag - at;
  // First snapshot, a new session, or hopelessly far off: start from the right place.
  if (p.newest < 0 || time < p.newest || Math.abs(error) > 4 * lag + 1) {
    return { newest: time, anchor: time - lag, anchorAt: now, rate: nominal };
  }
  // Ahead of where it should be: ease off. Behind: catch up. Never step.
  const trim = Math.min(0.25, Math.max(-0.25, (error / lag) * 0.2));
  return { newest: time, anchor: at, anchorAt: now, rate: nominal * (1 + trim) };
}
