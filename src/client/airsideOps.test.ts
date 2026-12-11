import { describe, expect, it } from "vitest";
import type { AircraftSnapshot, SimSnapshot } from "@/sim/types";
import { createOpsFleet, STATION, updateOpsFleet, type OpsVehicle } from "./airsideOps";

function snap(over: Partial<SimSnapshot>): SimSnapshot {
  return { aircraft: [], runway: "09", runwayClosure: null, ...over } as SimSnapshot;
}

function engineOut(over: Partial<AircraftSnapshot>): AircraftSnapshot {
  return {
    id: "e1",
    type: "A320",
    x: -200,
    y: 0,
    heading: 0,
    onGround: true,
    phase: "LANDING",
    emergency: { kind: "ENGINE", declaredAt: 0, deadline: 300, overdue: false, inspectUntil: null },
    ...over,
  } as AircraftSnapshot;
}

function run(fleet: OpsVehicle[], s: SimSnapshot, seconds: number) {
  for (let t = 0; t < seconds; t += 0.1) updateOpsFleet(fleet, s, 0.1);
}

const of = (fleet: OpsVehicle[], kind: OpsVehicle["kind"]) => fleet.filter((v) => v.kind === kind);

describe("airside ops vehicles", () => {
  it("stays in the station when nothing is happening", () => {
    const fleet = createOpsFleet();
    run(fleet, snap({}), 30);
    expect(fleet.every((v) => v.status === "idle")).toBe(true);
  });

  it("puts the fire trucks on standby beside the runway, then around a stopped aircraft, then home", () => {
    const fleet = createOpsFleet();
    const trucks = of(fleet, "FireTruck");
    run(fleet, snap({ aircraft: [engineOut({ phase: "FINAL", onGround: false, x: -3000, y: 0 })] }), 60);
    for (const t of trucks) {
      expect(t.status).toBe("out");
      expect(t.segs).toHaveLength(0);
      expect(t.pose.y).toBeCloseTo(-78, 0);
      expect(Math.abs(t.pose.y)).toBeGreaterThan(55); // off the runway strip
    }

    const stopped = engineOut({ emergency: { kind: "ENGINE", declaredAt: 0, deadline: 300, overdue: false, inspectUntil: 99 } });
    run(fleet, snap({ aircraft: [stopped] }), 60);
    for (const t of trucks) {
      expect(t.segs).toHaveLength(0);
      const d = Math.hypot(t.pose.x - stopped.x, t.pose.y - stopped.y);
      expect(d).toBeGreaterThan(30);
      expect(d).toBeLessThan(55);
      // Facing the aircraft.
      const bearing = Math.atan2(stopped.y - t.pose.y, stopped.x - t.pose.x);
      expect(Math.cos(bearing - t.pose.h)).toBeGreaterThan(0.8);
    }

    run(fleet, snap({}), 90);
    expect(trucks.every((t) => t.status === "idle")).toBe(true);
  });

  it("sweeps the runway with the plows in echelon while it is closed for snow, then brings them back", () => {
    const fleet = createOpsFleet();
    const plows = of(fleet, "SnowPlow");
    const closed = snap({ runwayClosure: { kind: "SNOW_REMOVAL", reason: "", until: 500 } });
    run(fleet, closed, 40);
    expect(plows.every((p) => p.status === "out" && Math.abs(p.pose.y) < 35)).toBe(true);
    // Lead plow furthest along.
    expect(plows[0]!.pose.x).toBeGreaterThan(plows[1]!.pose.x);
    expect(plows[1]!.pose.x).toBeGreaterThan(plows[2]!.pose.x);
    // Keeps sweeping, turning round at the ends, and never leaves the runway area.
    let maxX = -Infinity;
    let minX = Infinity;
    for (let t = 0; t < 600; t += 0.1) {
      updateOpsFleet(fleet, closed, 0.1);
      const p = plows[0]!.pose;
      maxX = Math.max(maxX, p.x);
      minX = Math.min(minX, p.x);
      expect(Math.abs(p.y)).toBeLessThan(45);
    }
    expect(maxX).toBeGreaterThan(1150);
    expect(minX).toBeLessThan(-1150);
    expect(of(fleet, "OpsCar")[0]!.status).toBe("idle");

    run(fleet, snap({}), 240);
    expect(plows.every((p) => p.status === "idle")).toBe(true);
  });

  it("sends the ops car out for an inspection closure", () => {
    const fleet = createOpsFleet();
    const car = of(fleet, "OpsCar")[0]!;
    run(fleet, snap({ runwayClosure: { kind: "BIRD_STRIKE", reason: "", until: 90 } }), 30);
    expect(car.status).toBe("out");
    expect(car.pose.y).toBeGreaterThan(STATION.doorY);
    expect(of(fleet, "SnowPlow").every((p) => p.status === "idle")).toBe(true);
  });
});
