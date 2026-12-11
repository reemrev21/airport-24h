import { describe, expect, it } from "vitest";
import type { AircraftSnapshot, SimSnapshot, TurnaroundTask } from "@/sim/types";
import { createFleet, depot, parkingSpot, trailPose, updateFleet, type Vehicle } from "./groundService";

function aircraft(over: Partial<AircraftSnapshot>): AircraftSnapshot {
  return {
    id: "a1",
    type: "A320",
    x: -90,
    y: 400,
    heading: Math.PI / 2,
    gate: "G2",
    phase: "TURNAROUND",
    turnaround: null,
    ...over,
  } as AircraftSnapshot;
}

function tasks(p: Partial<Record<TurnaroundTask["key"], number>>): TurnaroundTask[] {
  return (["DEBOARD", "BAGGAGE", "FUEL", "CLEAN", "BOARD", "DEICE"] as const).map((key) => ({ key, label: key, progress: p[key] ?? 0 }));
}

function snap(list: AircraftSnapshot[]): SimSnapshot {
  return { aircraft: list } as SimSnapshot;
}

function run(fleet: Vehicle[], s: SimSnapshot, seconds: number, live = () => null as null | { x: number; y: number; heading: number }) {
  for (let t = 0; t < seconds; t += 0.1) updateFleet(fleet, s, 0.1, live);
}

const pick = (fleet: Vehicle[], role: Vehicle["role"]) => fleet.find((v) => v.gate === "G2" && v.role === role)!;

describe("ground service vehicles", () => {
  it("brings the de-icing truck behind the wing only while de-icing", () => {
    const fleet = createFleet();
    const deice = pick(fleet, "deice");
    run(fleet, snap([aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 1, FUEL: 1, CLEAN: 1, BOARD: 0.5 }) })]), 30);
    expect(deice.status).toBe("idle");
    run(fleet, snap([aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 1, FUEL: 1, CLEAN: 1, BOARD: 1, DEICE: 0.4 }) })]), 60);
    expect(deice.status).toBe("parked");
    const spot = parkingSpot("deice", "A320");
    // North-up aircraft: starboard is +x, forward is +y; the truck faces forward, aft of the gear.
    expect(deice.pose.x).toBeCloseTo(-90 + spot.s, 1);
    expect(deice.pose.y).toBeCloseTo(400 + spot.x, 1);
    expect(spot.x).toBeLessThan(-5);
    run(fleet, snap([aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 1, FUEL: 1, CLEAN: 1, BOARD: 1, DEICE: 1 }) })]), 120);
    expect(deice.status).toBe("idle");
  });

  it("drives the fuel truck to the wing while fuelling and back afterwards", () => {
    const fleet = createFleet();
    const fuel = pick(fleet, "fuel");
    run(fleet, snap([aircraft({ turnaround: tasks({ FUEL: 0.3 }) })]), 60);
    expect(fuel.status).toBe("parked");
    const spot = parkingSpot("fuel", "A320");
    // Parked north-up aircraft: starboard is +x, forward is +y.
    expect(fuel.pose.x).toBeCloseTo(-90 + spot.s, 3);
    expect(fuel.pose.y).toBeCloseTo(400 + spot.x, 3);
    // Other vehicles stay home.
    expect(pick(fleet, "catering").status).toBe("idle");

    run(fleet, snap([aircraft({ turnaround: tasks({ FUEL: 1 }) })]), 60);
    expect(fuel.status).toBe("idle");
    const home = depot("G2", "fuel");
    expect(Math.hypot(fuel.pose.x - home.x, fuel.pose.y - home.y)).toBeLessThan(0.01);
  });

  it("parks the tug at the nose, tows during pushback and then leaves", () => {
    const fleet = createFleet();
    const tug = pick(fleet, "tug");
    run(fleet, snap([aircraft({ phase: "READY" })]), 60);
    expect(tug.status).toBe("parked");

    const pushing = aircraft({ phase: "PUSHBACK", y: 380 });
    run(fleet, snap([pushing]), 1, () => ({ x: -90, y: 380, heading: Math.PI / 2 }));
    expect(tug.status).toBe("attached");
    expect(tug.pose.y).toBeCloseTo(380 + parkingSpot("tug", "A320").x, 3);

    run(fleet, snap([aircraft({ phase: "AWAITING_TAXI", gate: null, y: 300, heading: Math.PI })]), 90);
    expect(tug.status).toBe("idle");
  });

  it("keeps the baggage carts on the tractor's track", () => {
    const fleet = createFleet();
    const train = pick(fleet, "baggage");
    run(fleet, snap([aircraft({ turnaround: tasks({ BAGGAGE: 0.5 }) })]), 60);
    expect(train.status).toBe("parked");
    const cart = trailPose(train, 4.2);
    expect(Math.hypot(cart.x - train.pose.x, cart.y - train.pose.y)).toBeCloseTo(4.2, 0);
  });
});
