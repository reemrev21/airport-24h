/**
 * Engine sound model: how hard each aircraft's engines are working, and which
 * aircraft get one of the few engine voices. Pure, so it can be tested.
 */
import type { AircraftSnapshot, AircraftTypeCode } from "@/sim/types";

export interface EngineState {
  /** 0 engines off … 1 takeoff power. */
  thrust: number;
  /** Reverse thrust on the landing roll: a rougher, brighter roar. */
  reverse: boolean;
}

const OFF: EngineState = { thrust: 0, reverse: false };
const IDLE = 0.22;

export function engineState(ac: Pick<AircraftSnapshot, "phase" | "speed" | "onGround" | "trafficHold" | "holdPosition">): EngineState {
  const moving = ac.speed > 1 && !ac.trafficHold && !ac.holdPosition;
  switch (ac.phase) {
    case "TAKEOFF_ROLL":
    case "GO_AROUND":
      return { thrust: 1, reverse: false };
    case "CLIMB":
    case "DEPARTED":
      return { thrust: 0.9, reverse: false };
    case "APPROACH":
    case "HOLDING":
      return { thrust: 0.5, reverse: false };
    case "FINAL":
      return { thrust: 0.42, reverse: false };
    case "LANDING": {
      if (!ac.onGround) return { thrust: 0.35, reverse: false };
      // Reversers from touchdown, stowed again by about 60 kt.
      const k = Math.min(1, Math.max(0, (ac.speed - 30) / 35));
      return k > 0 ? { thrust: IDLE + 0.6 * k, reverse: true } : { thrust: IDLE, reverse: false };
    }
    case "LINE_UP":
      return { thrust: moving ? 0.32 : IDLE, reverse: false };
    case "TAXI_IN":
    case "TAXI_OUT":
      return { thrust: moving ? 0.3 : IDLE, reverse: false };
    case "PUSHBACK":
      // Engines spool up during the push.
      return { thrust: 0.16, reverse: false };
    case "AWAITING_GATE":
    case "AWAITING_TAXI":
    case "HOLD_SHORT":
      return { thrust: IDLE, reverse: false };
    case "TURNAROUND":
    case "READY":
    case "CRASHED":
      return OFF;
  }
}

/** Relative loudness and pitch of each type: the big twin is louder and deeper. */
export const ENGINE_CHARACTER: Record<AircraftTypeCode, { loudness: number; pitch: number }> = {
  A320: { loudness: 1, pitch: 1 },
  B737: { loudness: 1, pitch: 1.08 },
  B777: { loudness: 1.5, pitch: 0.78 },
  B787: { loudness: 1.2, pitch: 0.86 },
  A380: { loudness: 1.7, pitch: 0.7 },
};

/** Distance within which a source is at full level, metres (matches the panner's refDistance). */
export const ENGINE_REF_DISTANCE = 250;

export interface Placed {
  id: string;
  /** three.js world position. */
  position: [number, number, number];
}

/**
 * The `count` aircraft that would be loudest at the listener. Engines that are
 * off never get a voice.
 */
export function loudest<T extends Placed>(
  sources: Array<T & { state: EngineState; type: AircraftTypeCode }>,
  listener: [number, number, number],
  count: number,
): T[] {
  return sources
    .filter((s) => s.state.thrust > 0)
    .map((s) => {
      const d = Math.hypot(s.position[0] - listener[0], s.position[1] - listener[1], s.position[2] - listener[2]);
      const level = (s.state.thrust * ENGINE_CHARACTER[s.type].loudness * ENGINE_REF_DISTANCE) / Math.max(d, ENGINE_REF_DISTANCE);
      return { s, level };
    })
    .sort((a, b) => b.level - a.level)
    .slice(0, count)
    .map((x) => x.s);
}
