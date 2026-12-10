import { describe, expect, it } from "vitest";
import { GATES, HOLD_SHORT_NODE, buildAirportGraph } from "./airport";
import { Simulation } from "./engine";
import { AIRLINES, generateSchedule, type ScheduledFlight } from "./schedule";
import type { Phase } from "./types";

function arrival(id: string, sta: number, type: ScheduledFlight["type"] = "A320"): ScheduledFlight {
  return {
    id,
    type,
    airline: AIRLINES[0]!,
    arrivalCallsign: `AXR${id}1`,
    departureCallsign: `AXR${id}2`,
    origin: "NRT",
    destination: "HKG",
    sta,
    std: sta + 400,
    spawnTime: sta - 180,
  };
}

function parked(id: string, gate: "G1" | "G2" | "G3" | "G4", std: number): ScheduledFlight {
  return {
    ...arrival(id, 0),
    sta: null,
    std,
    spawnTime: 0,
    startGate: gate,
    startProgress: 1,
  };
}

/** Steps until `predicate` holds or the time budget runs out. */
function runUntil(sim: Simulation, predicate: () => boolean, maxSeconds = 900): void {
  const end = sim.time + maxSeconds;
  while (!predicate() && sim.time < end) sim.step(0.1);
  if (!predicate()) throw new Error(`condition not reached by t=${sim.time.toFixed(1)}`);
}

const phaseOf = (sim: Simulation, id: string): Phase | undefined => sim.get(id)?.phase;

describe("taxi graph", () => {
  const g = buildAirportGraph();

  it("routes every runway exit to every gate", () => {
    for (const exit of ["X3R", "X4R", "X5R"]) {
      for (const gate of Object.values(GATES)) {
        expect(g.findPath(exit, gate.node), `${exit}→${gate.node}`).not.toBeNull();
      }
    }
  });

  it("routes every gate lane to the hold-short point", () => {
    for (const gate of Object.values(GATES)) {
      const path = g.findPath(gate.laneNode, HOLD_SHORT_NODE);
      expect(path?.[0]).toBe(gate.laneNode);
      expect(path?.at(-1)).toBe(HOLD_SHORT_NODE);
    }
  });

  it("is one-way: no route back from the apron to the runway exits", () => {
    expect(g.findPath("G1B", "X3R")).toBeNull();
  });
});

describe("schedule", () => {
  it("is deterministic per seed", () => {
    expect(generateSchedule(7)).toEqual(generateSchedule(7));
    expect(generateSchedule(7)).not.toEqual(generateSchedule(8));
  });

  it("keeps arrivals spaced and departures after arrivals", () => {
    const arrivals = generateSchedule(3).filter((f) => f.sta !== null);
    expect(arrivals.length).toBeGreaterThan(40);
    for (let i = 1; i < arrivals.length; i++) {
      expect(arrivals[i]!.sta! - arrivals[i - 1]!.sta!).toBeGreaterThanOrEqual(50);
    }
    for (const f of arrivals) expect(f.std).toBeGreaterThan(f.sta!);
  });
});

describe("aircraft lifecycle", () => {
  it("lands, parks, turns around, pushes back, taxis and departs", () => {
    const sim = new Simulation({ schedule: [arrival("A", 180)] });
    const id = "A";
    expect(phaseOf(sim, id)).toBe("APPROACH");

    sim.command({ type: "CLEAR_TO_LAND", aircraftId: id });
    sim.command({ type: "ASSIGN_GATE", aircraftId: id, gate: "G2" });
    runUntil(sim, () => phaseOf(sim, id) === "FINAL");
    runUntil(sim, () => phaseOf(sim, id) === "LANDING");
    expect(sim.stats.arrivals).toBe(1);
    runUntil(sim, () => phaseOf(sim, id) === "TURNAROUND");
    expect(sim.get(id)!.x).toBe(GATES.G2.x);
    expect(sim.get(id)!.callsign).toBe("AXRA2");
    expect(sim.gateOwnerOf("G2")).toBe(id);

    runUntil(sim, () => phaseOf(sim, id) === "READY");
    sim.command({ type: "PUSHBACK", aircraftId: id });
    runUntil(sim, () => phaseOf(sim, id) === "AWAITING_TAXI");
    expect(sim.gateOwnerOf("G2")).toBeNull();

    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: id });
    runUntil(sim, () => phaseOf(sim, id) === "HOLD_SHORT");
    sim.command({ type: "CLEARED_FOR_TAKEOFF", aircraftId: id });
    runUntil(sim, () => phaseOf(sim, id) === "CLIMB");
    expect(sim.stats.departures).toBe(1);
    runUntil(sim, () => sim.get(id) === undefined);

    expect(sim.stats.collisions + sim.stats.runwayIncursions + sim.stats.separationLosses).toBe(0);
    expect(sim.stats.completedMovements).toBe(2);
  });

  it("enters holding without a landing clearance and lands once cleared", () => {
    const sim = new Simulation({ schedule: [arrival("H", 180)] });
    runUntil(sim, () => phaseOf(sim, "H") === "HOLDING");
    sim.run(60);
    expect(phaseOf(sim, "H")).toBe("HOLDING");
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "H" });
    runUntil(sim, () => phaseOf(sim, "H") === "LANDING", 1200);
  });

  it("waits on the taxiway without a gate, then taxis in when assigned", () => {
    const sim = new Simulation({ schedule: [arrival("W", 180, "B777")] });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "W" });
    runUntil(sim, () => phaseOf(sim, "W") === "AWAITING_GATE");
    expect(sim.command({ type: "ASSIGN_GATE", aircraftId: "W", gate: "G4" }).ok).toBe(true);
    runUntil(sim, () => phaseOf(sim, "W") === "TURNAROUND");
  });

  it("rejects a gate that is already occupied", () => {
    const sim = new Simulation({ schedule: [parked("P", "G1", 500), arrival("Q", 180)] });
    const res = sim.command({ type: "ASSIGN_GATE", aircraftId: "Q", gate: "G1" });
    expect(res.ok).toBe(false);
  });

  it("goes around on command and returns to the hold", () => {
    const sim = new Simulation({ schedule: [arrival("G", 180)] });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "G" });
    runUntil(sim, () => phaseOf(sim, "G") === "FINAL");
    sim.run(10);
    sim.command({ type: "GO_AROUND", aircraftId: "G" });
    expect(phaseOf(sim, "G")).toBe("GO_AROUND");
    runUntil(sim, () => phaseOf(sim, "G") === "HOLDING", 600);
  });
});

describe("conflict detection", () => {
  it("flags a runway incursion when landing on an occupied runway", () => {
    const sim = new Simulation({ schedule: [parked("D", "G4", 400), arrival("L", 300)] });
    sim.run(1);
    // Departure to the runway and lined up, then left there.
    sim.command({ type: "PUSHBACK", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "HOLD_SHORT");
    sim.command({ type: "LINE_UP_AND_WAIT", aircraftId: "D" });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "L" });
    runUntil(sim, () => phaseOf(sim, "L") === "LANDING" || phaseOf(sim, "L") === "CRASHED", 900);
    expect(sim.stats.runwayIncursions).toBeGreaterThanOrEqual(1);
  });

  it("taxiing aircraft stop behind traffic instead of colliding", () => {
    const sim = new Simulation({
      schedule: [parked("A", "G4", 300), parked("B", "G3", 300)],
    });
    sim.run(1);
    // G3 pushes back first; G4 pushes back and taxis behind it.
    sim.command({ type: "PUSHBACK", aircraftId: "B" });
    runUntil(sim, () => phaseOf(sim, "B") === "AWAITING_TAXI");
    sim.command({ type: "PUSHBACK", aircraftId: "A" });
    runUntil(sim, () => phaseOf(sim, "A") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "A" });
    sim.run(30);
    expect(sim.get("A")!.trafficHold).toBe(true);
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "B" });
    runUntil(sim, () => phaseOf(sim, "A") === "HOLD_SHORT" || phaseOf(sim, "A") === "TAXI_OUT" && sim.get("A")!.trafficHold);
    expect(sim.stats.collisions).toBe(0);
  });

  it("records a collision when an aircraft pushes back into a taxiing one", () => {
    const sim = new Simulation({ schedule: [parked("A", "G4", 300), parked("B", "G2", 300)] });
    sim.run(1);
    sim.command({ type: "PUSHBACK", aircraftId: "A" });
    runUntil(sim, () => phaseOf(sim, "A") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "A" });
    // Stop A right behind G2's lane node, then push B back into it.
    runUntil(sim, () => sim.get("A")!.x < GATES.G2.x + 5);
    sim.command({ type: "HOLD_POSITION", aircraftId: "A" });
    runUntil(sim, () => sim.get("A")!.speed === 0);
    sim.command({ type: "PUSHBACK", aircraftId: "B" });
    runUntil(sim, () => sim.stats.collisions > 0, 120);
    expect(phaseOf(sim, "A")).toBe("CRASHED");
  });
});

describe("full day smoke test", () => {
  it("runs a busy schedule with an auto-controller without crashing", () => {
    const sim = new Simulation({ seed: 11 });
    const gates = ["G1", "G2", "G3", "G4"] as const;
    for (let t = 0; t < 3000; t += 1) {
      for (const ac of sim.list()) {
        const cmds = sim.availableCommands(ac);
        if (cmds.includes("CLEAR_TO_LAND") && sim.list().filter((o) => o.phase === "FINAL").length === 0) {
          sim.command({ type: "CLEAR_TO_LAND", aircraftId: ac.id });
        }
        if (cmds.includes("ASSIGN_GATE") && !ac.gate) {
          const free = gates.find((g) => sim.gateOwnerOf(g) === null);
          if (free) sim.command({ type: "ASSIGN_GATE", aircraftId: ac.id, gate: free });
        }
        for (const c of ["PUSHBACK", "TAXI_TO_RUNWAY"] as const) {
          if (cmds.includes(c)) sim.command({ type: c, aircraftId: ac.id });
        }
      }
      sim.run(1);
    }
    expect(sim.stats.arrivals).toBeGreaterThan(10);
    const snap = sim.snapshot();
    expect(snap.aircraft.every((a) => Number.isFinite(a.x) && Number.isFinite(a.alt))).toBe(true);
  });
});
