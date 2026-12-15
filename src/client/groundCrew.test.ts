import { describe, expect, it } from "vitest";
import type { AircraftSnapshot, SimSnapshot, TurnaroundTask } from "@/sim/types";
import { createCrew, crewDoor, updateCrew, type Worker } from "./groundCrew";
import { createFleet, updateFleet, type Vehicle } from "./groundService";

function aircraft(over: Partial<AircraftSnapshot>): AircraftSnapshot {
  return { id: "a1", type: "A320", x: -90, y: 400, heading: Math.PI / 2, gate: "G2", phase: "TURNAROUND", turnaround: null, ...over } as AircraftSnapshot;
}

function tasks(p: Partial<Record<TurnaroundTask["key"], number>>): TurnaroundTask[] {
  return (["DEBOARD", "BAGGAGE", "FUEL", "CLEAN", "BOARD", "DEICE"] as const).map((key) => ({ key, label: key, progress: p[key] ?? 0 }));
}

type Live = () => null | { x: number; y: number; heading: number };

function run(crew: Worker[], fleet: Vehicle[], list: AircraftSnapshot[], seconds: number, live: Live = () => null) {
  const s = { aircraft: list } as SimSnapshot;
  for (let t = 0; t < seconds; t += 0.1) {
    updateFleet(fleet, s, 0.1, live);
    updateCrew(crew, fleet, s, 0.1, live);
  }
}

const pick = (crew: Worker[], role: Worker["role"]) => crew.find((w) => w.gate === "G2" && w.role === role)!;

describe("ground crew", () => {
  it("marshals an arrival onto the stand, signals stop and walks back in", () => {
    const crew = createCrew();
    const fleet = createFleet();
    const marshal = pick(crew, "marshal");
    run(crew, fleet, [aircraft({ phase: "TAXI_IN", y: 100 })], 5);
    expect(marshal.shown).toBe(false);

    run(crew, fleet, [aircraft({ phase: "TAXI_IN", y: 250 })], 60);
    expect(marshal.action).toBe("wave");
    // On the centreline, ahead of the nose and facing the aircraft.
    expect(marshal.x).toBeCloseTo(-90, 3);
    expect(marshal.y).toBeGreaterThan(400 + 0.47 * 37.6);
    expect(Math.sin(marshal.h)).toBeCloseTo(-1, 3);

    run(crew, fleet, [aircraft({})], 2);
    expect(marshal.action).toBe("stop");
    run(crew, fleet, [aircraft({})], 120);
    expect(marshal.shown).toBe(false);
    const door = crewDoor("G2", "marshal");
    expect(Math.hypot(marshal.x - door.x, marshal.y - door.y)).toBeLessThan(0.01);
  });

  it("puts the fueller and the baggage handlers out only while their vehicles are parked", () => {
    const crew = createCrew();
    const fleet = createFleet();
    run(crew, fleet, [aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 0.3, FUEL: 0.3 }) })], 90);
    expect(pick(crew, "fuel").action).toBe("work");
    const handler = pick(crew, "bagAft");
    expect(handler.shown).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      run(crew, fleet, [aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 0.3, FUEL: 0.3 }) })], 1);
      seen.add(handler.action);
    }
    expect([...seen].sort()).toEqual(["carry", "walk", "work"]);

    run(crew, fleet, [aircraft({ turnaround: tasks({ DEBOARD: 1, BAGGAGE: 1, FUEL: 1 }) })], 1);
    expect(pick(crew, "fuel").shown).toBe(false);
    expect(handler.shown).toBe(false);
    // Only the dispatcher is still out.
    expect(crew.filter((w) => w.shown).map((w) => w.role)).toEqual(["dispatch"]);
  });

  it("walks the wingtips out with a pushback", () => {
    const crew = createCrew();
    const fleet = createFleet();
    run(crew, fleet, [aircraft({ phase: "READY" })], 90);
    const port = pick(crew, "wingPort");
    const starboard = pick(crew, "wingStarboard");
    expect(port.action).toBe("stand");
    // Heading north: port is west, starboard east, both clear of the wingtips.
    expect(port.x).toBeLessThan(-90 - 17);
    expect(starboard.x).toBeGreaterThan(-90 + 17);

    const y0 = port.y;
    let y = 400;
    const pushing = aircraft({ phase: "PUSHBACK" });
    for (let i = 0; i < 100; i++) {
      y -= 0.15;
      run(crew, fleet, [pushing], 0.1, () => ({ x: -90, y, heading: Math.PI / 2 }));
    }
    expect(port.action).toBe("walk");
    expect(port.y).toBeCloseTo(y0 - 15, 0);

    run(crew, fleet, [aircraft({ phase: "AWAITING_TAXI", gate: null, y: 300 })], 120);
    expect(crew.some((w) => w.shown)).toBe(false);
  });
});
