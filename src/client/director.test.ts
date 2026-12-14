import { describe, expect, it } from "vitest";
import { RUNWAY } from "@/sim/airport";
import type { AircraftSnapshot } from "@/sim/types";
import { framing, interest, MIN_HOLD, nextShot, type Shot, shouldCut, spotterAnchor } from "./director";

function ac(over: Partial<AircraftSnapshot>): AircraftSnapshot {
  return {
    id: "a1",
    callsign: "TST1",
    type: "A320",
    phase: "TAXI_OUT",
    x: 0,
    y: 200,
    alt: 0,
    heading: 0,
    emergency: null,
    ...over,
  } as AircraftSnapshot;
}

/** Deterministic stand-in for Math.random. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

describe("camera director", () => {
  it("rates a landing above a taxi, and a close final above a distant one", () => {
    expect(interest(ac({ phase: "LANDING" }))).toBeGreaterThan(interest(ac({ phase: "TAXI_IN" })));
    expect(interest(ac({ phase: "FINAL", alt: 120 }))).toBeGreaterThan(interest(ac({ phase: "FINAL", alt: 600 })));
    expect(interest(ac({ phase: "READY" }))).toBe(0);
    expect(interest(ac({ phase: "DEPARTED" }))).toBe(0);
  });

  it("puts a landing jet in front of a spotter beside the touchdown zone", () => {
    const landing = ac({ id: "L", phase: "LANDING", x: RUNWAY.touchdownX - 300, y: 0 });
    const shot = nextShot(null, [ac({ id: "T" }), landing], "09", 0, seq(0.9));
    expect(shot.subject).toBe("L");
    expect(shot.kind).toBe("spotter");
    // South of the runway, downstream of touchdown.
    expect(shot.anchor![2]).toBeGreaterThan(RUNWAY.width);
    expect(shot.anchor![0]).toBeGreaterThan(RUNWAY.touchdownX);
  });

  it("mirrors the spotter for runway 27", () => {
    const a09 = spotterAnchor(ac({ phase: "LANDING" }), "09");
    const a27 = spotterAnchor(ac({ phase: "LANDING" }), "27");
    expect(a27[0]).toBeCloseTo(-a09[0]);
    const roll27 = spotterAnchor(ac({ phase: "TAKEOFF_ROLL" }), "27");
    expect(roll27[0]).toBeLessThan(RUNWAY.endX);
    expect(roll27[0]).toBeGreaterThan(RUNWAY.thresholdX);
  });

  it("keeps the tower's binoculars for traffic near the field", () => {
    const far = ac({ id: "F", phase: "GO_AROUND", x: 4000, y: 0, alt: 600 });
    for (let i = 0; i < 20; i++) {
      expect(nextShot(null, [far], "09", 0, seq(i / 20)).kind).not.toBe("tower");
    }
  });

  it("drifts over the field when nothing is moving", () => {
    const shot = nextShot(null, [ac({ phase: "READY" })], "09", 5, seq(0.5));
    expect(shot.kind).toBe("overview");
    expect(shot.subject).toBeNull();
  });

  it("doesn't repeat the same shot of the same aircraft", () => {
    const taxi = ac({ id: "T", phase: "TAXI_OUT" });
    const first = nextShot(null, [taxi], "09", 0, seq(0.9));
    const second = nextShot(first, [taxi], "09", 20, seq(0.9));
    expect(second.subject).toBe("T");
    expect(second.kind).not.toBe(first.kind);
  });

  it("holds a shot, then cuts to something much more interesting", () => {
    const taxi = ac({ id: "T", phase: "TAXI_OUT" });
    const shot: Shot = { kind: "dolly", subject: "T", start: 0, until: 30, score: interest(taxi), seed: 0.2, anchor: null };
    const roll = ac({ id: "R", phase: "TAKEOFF_ROLL", y: 0 });
    expect(shouldCut(shot, [taxi, roll], MIN_HOLD - 1)).toBe(false);
    expect(shouldCut(shot, [taxi, roll], MIN_HOLD + 1)).toBe(true);
    expect(shouldCut(shot, [taxi], MIN_HOLD + 1)).toBe(false);
    expect(shouldCut(shot, [taxi], 31)).toBe(true);
  });

  it("cuts at once when the subject leaves", () => {
    const shot: Shot = { kind: "chase", subject: "gone", start: 0, until: 30, score: 6, seed: 0, anchor: null };
    expect(shouldCut(shot, [ac({ id: "other" })], 1)).toBe(true);
  });

  it("ends a spotter shot once the jet has gone well past", () => {
    const anchor = spotterAnchor(ac({ phase: "LANDING" }), "09");
    const shot: Shot = { kind: "spotter", subject: "L", start: 0, until: 30, score: 10, seed: 0, anchor };
    const near = ac({ id: "L", phase: "LANDING", x: anchor[0] + 200, y: 0, heading: 0 });
    const past = ac({ id: "L", phase: "LANDING", x: anchor[0] + 1000, y: 0, heading: 0 });
    expect(shouldCut(shot, [near], MIN_HOLD + 1)).toBe(false);
    expect(shouldCut(shot, [past], MIN_HOLD + 1)).toBe(true);
  });

  it("frames the subject: spotter zooms with distance, chase sits behind", () => {
    const anchor = spotterAnchor(ac({ phase: "LANDING" }), "09");
    const shot: Shot = { kind: "spotter", subject: "L", start: 0, until: 30, score: 10, seed: 0, anchor };
    const pose = { x: anchor[0] - 2000, y: 0, alt: 60, heading: 0, length: 38 };
    const far = framing(shot, pose, 1);
    const close = framing(shot, { ...pose, x: anchor[0] - 100, alt: 0 }, 1);
    expect(far.fov).toBeLessThan(close.fov);
    expect(far.position).toEqual(anchor);

    const chase = framing({ ...shot, kind: "chase", anchor: null }, { x: 100, y: 0, alt: 0, heading: 0, length: 38 }, 1);
    // Heading 0 is +x, so behind is smaller x.
    expect(chase.position[0]).toBeLessThan(100);
    expect(chase.look[0]).toBeGreaterThan(100);
  });

  it("calm mode only uses cameras that stay put", () => {
    const taxi = ac({ id: "T", phase: "TAXI_OUT" });
    const turn = ac({ id: "G", phase: "TURNAROUND" });
    const landing = ac({ id: "L", phase: "LANDING", x: RUNWAY.touchdownX - 300, y: 0 });
    for (let i = 0; i < 20; i++) {
      const shot = nextShot(null, [taxi, turn, landing], "09", 0, seq(i / 20, 0.1), true);
      expect(["spotter", "tower"]).toContain(shot.kind);
      expect(shot.subject).toBe("L");
    }
    const ground = nextShot(null, [taxi, turn], "09", 0, seq(0.5), true);
    expect(ground.kind).toBe("overview");
    expect(ground.still).toBe(true);
    const a = framing(ground, null, 0).position;
    const b = framing(ground, null, 30).position;
    expect(b).toEqual(a);
  });
});
