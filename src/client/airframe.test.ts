import { describe, expect, it } from "vitest";
import { AIRFRAME, engineExhausts, lightSpots, mainWheels } from "./airframe";
import type { AircraftTypeCode } from "@/sim/types";

const TYPES = Object.keys(AIRFRAME) as AircraftTypeCode[];

describe("airframe", () => {
  it("puts the engine nozzles under the wings, mirrored, near the main gear", () => {
    for (const type of TYPES) {
      const a = AIRFRAME[type];
      const nozzles = engineExhausts(type);
      expect(nozzles).toHaveLength(a.engines.length * 2);
      for (const [x, y, z] of nozzles) {
        // Below the wing but clear of the ground.
        expect(y).toBeGreaterThan(a.engineRadius * 0.9);
        expect(y).toBeLessThan(a.radius * a.height + a.clearance + 2);
        // Around the main gear, well behind the nose and ahead of the tail.
        expect(Math.abs(x)).toBeLessThan(a.length * 0.35);
        expect(a.engines).toContain(Math.abs(z));
      }
      expect(nozzles.filter((n) => n[2] > 0)).toHaveLength(nozzles.length / 2);
    }
  });

  it("gives the A380 four engines and the twins two", () => {
    expect(engineExhausts("A380")).toHaveLength(4);
    expect(engineExhausts("A320")).toHaveLength(2);
  });

  it("puts the landing lights at the wing roots and the taxi light on the nose", () => {
    for (const type of TYPES) {
      const a = AIRFRAME[type];
      const { landing, taxi } = lightSpots(type);
      expect(landing).toHaveLength(2);
      expect(landing[0]![2]).toBeCloseTo(-landing[1]![2]);
      expect(Math.abs(landing[0]![2])).toBeGreaterThan(a.radius);
      // Nose gear is far ahead of the main gear.
      expect(taxi[0]).toBeGreaterThan(a.length * 0.3);
      expect(taxi[2]).toBe(0);
    }
  });

  it("places the main wheels half the track either side", () => {
    const [s, p] = mainWheels("B777");
    expect(s![2]).toBeCloseTo(AIRFRAME.B777.track / 2);
    expect(p![2]).toBeCloseTo(-AIRFRAME.B777.track / 2);
  });
});
