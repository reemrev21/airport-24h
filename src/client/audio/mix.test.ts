import { describe, expect, it } from "vitest";
import type { Phase } from "@/sim/types";
import { engineState, loudest } from "./mix";

const ac = (phase: Phase, speed = 0, onGround = true) => ({ phase, speed, onGround, trafficHold: false, holdPosition: false });

describe("engine state", () => {
  it("is loudest on the takeoff roll and silent at the gate", () => {
    expect(engineState(ac("TAKEOFF_ROLL", 40)).thrust).toBe(1);
    expect(engineState(ac("TURNAROUND")).thrust).toBe(0);
    expect(engineState(ac("READY")).thrust).toBe(0);
    expect(engineState(ac("TAXI_OUT", 8)).thrust).toBeGreaterThan(engineState(ac("HOLD_SHORT")).thrust);
    expect(engineState(ac("TAXI_OUT", 8)).thrust).toBeLessThan(engineState(ac("FINAL", 70, false)).thrust);
  });

  it("uses reversers just after touchdown and stows them by taxi speed", () => {
    const fast = engineState(ac("LANDING", 65));
    expect(fast.reverse).toBe(true);
    expect(fast.thrust).toBeGreaterThan(0.7);
    expect(engineState(ac("LANDING", 20)).reverse).toBe(false);
    expect(engineState(ac("LANDING", 70, false)).reverse).toBe(false);
  });

  it("idles while held by traffic", () => {
    expect(engineState({ ...ac("TAXI_IN", 6), trafficHold: true }).thrust).toBe(engineState(ac("HOLD_SHORT")).thrust);
  });
});

describe("voice allocation", () => {
  const src = (id: string, x: number, thrust: number, type: "A320" | "B777" = "A320") => ({
    id,
    type,
    position: [x, 0, 0] as [number, number, number],
    state: { thrust, reverse: false },
  });

  it("picks the aircraft loudest at the listener, never ones with engines off", () => {
    const picked = loudest(
      [src("far-takeoff", 5000, 1), src("near-taxi", 100, 0.3), src("parked", 10, 0), src("mid-777", 800, 0.5, "B777")],
      [0, 0, 0],
      2,
    ).map((s) => s.id);
    expect(picked).toEqual(["near-taxi", "mid-777"]);
  });
});
