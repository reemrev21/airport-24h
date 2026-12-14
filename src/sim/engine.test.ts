import { describe, expect, it } from "vitest";
import { GATES, HOLD_SHORT_NODE, RUNWAYS, buildAirportGraph } from "./airport";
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

  it("names the phase in words when refusing a command out of turn", () => {
    const sim = new Simulation({ schedule: [parked("P", "G1", 500)] });
    const res = sim.command({ type: "CLEAR_TO_LAND", aircraftId: "P" });
    expect(res.ok).toBe(false);
    expect(res.reason).toMatchObject({ k: "sim.cmd.notNow", p: { phase: { k: "ui.phase.TURNAROUND" } } });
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

describe("punctuality", () => {
  it("judges departures at off-block, not at takeoff", () => {
    const sim = new Simulation({ schedule: [parked("P", "G1", 20)] });
    sim.run(1);
    expect(sim.command({ type: "PUSHBACK", aircraftId: "P" }).ok).toBe(true);
    expect(sim.get("P")?.flight.offBlock).not.toBeNull();
    expect(sim.stats.onTimeMovements).toBe(1);
    runUntil(sim, () => phaseOf(sim, "P") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "P" });
    runUntil(sim, () => phaseOf(sim, "P") === "HOLD_SHORT");
    sim.command({ type: "CLEARED_FOR_TAKEOFF", aircraftId: "P" });
    runUntil(sim, () => phaseOf(sim, "P") === "CLIMB");
    // Takeoff is long after the STD but the flight stays on time.
    expect(sim.time).toBeGreaterThan(20 + 90);
    expect(sim.stats.completedMovements).toBe(1);
    expect(sim.stats.onTimeMovements).toBe(1);
    expect(sim.stats.departures).toBe(1);
  });

  it("counts a late pushback as a delay", () => {
    const sim = new Simulation({ schedule: [parked("P", "G1", 20)] });
    sim.run(200);
    sim.command({ type: "PUSHBACK", aircraftId: "P" });
    expect(sim.stats.onTimeMovements).toBe(0);
    expect(sim.stats.totalDelay).toBeGreaterThan(150);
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

describe("weather", () => {
  /** Sim seconds from touchdown to vacating the runway. */
  function rollout(kind: "CLEAR" | "RAIN"): number {
    const sim = new Simulation({ schedule: [arrival("R", 180)], weather: kind });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "R" });
    runUntil(sim, () => phaseOf(sim, "R") === "LANDING");
    const t0 = sim.time;
    runUntil(sim, () => phaseOf(sim, "R") === "TAXI_IN");
    return sim.time - t0;
  }

  it("a wet runway keeps landing traffic on the runway longer", () => {
    expect(rollout("RAIN")).toBeGreaterThan(rollout("CLEAR") + 3);
  });

  it("fog slows taxiing", () => {
    const taxiTime = (kind: "CLEAR" | "FOG") => {
      const sim = new Simulation({ schedule: [parked("T", "G1", 400)], weather: kind });
      sim.run(1);
      sim.command({ type: "PUSHBACK", aircraftId: "T" });
      runUntil(sim, () => phaseOf(sim, "T") === "AWAITING_TAXI");
      sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "T" });
      const t0 = sim.time;
      runUntil(sim, () => phaseOf(sim, "T") === "HOLD_SHORT");
      return sim.time - t0;
    };
    expect(taxiTime("FOG")).toBeGreaterThan(taxiTime("CLEAR") * 1.4);
  });

  it("reports the weather in snapshots", () => {
    const sim = new Simulation({ schedule: [], weather: "STORM" });
    expect(sim.snapshot().weather.kind).toBe("STORM");
    sim.setWeather("CLEAR");
    expect(sim.snapshot().weather.kind).toBe("CLEAR");
  });
});

describe("random events", () => {
  it("runway inspection sends traffic on final around and blocks clearances until it reopens", () => {
    const sim = new Simulation({ schedule: [arrival("F", 180), parked("D", "G1", 400)] });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "F" });
    runUntil(sim, () => phaseOf(sim, "F") === "FINAL");
    expect(sim.triggerEvent("RUNWAY_INSPECTION")).toBe(true);
    expect(phaseOf(sim, "F")).toBe("GO_AROUND");
    expect(sim.snapshot().runwayClosure).not.toBeNull();
    runUntil(sim, () => phaseOf(sim, "F") === "HOLDING", 600);
    if (sim.runwayClosure) {
      expect(sim.availableCommands(sim.get("F")!)).not.toContain("CLEAR_TO_LAND");
    }
    runUntil(sim, () => sim.runwayClosure === null, 200);
    expect(sim.availableCommands(sim.get("F")!)).toContain("CLEAR_TO_LAND");
  });

  it("does not close the runway while it is occupied", () => {
    const sim = new Simulation({ schedule: [parked("D", "G4", 400)] });
    sim.run(1);
    sim.command({ type: "PUSHBACK", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "HOLD_SHORT");
    sim.command({ type: "LINE_UP_AND_WAIT", aircraftId: "D" });
    sim.run(5);
    expect(sim.triggerEvent("RUNWAY_INSPECTION")).toBe(false);
  });

  it("lists as triggerable exactly the events that would fire", () => {
    const kinds = [
      "FUEL_EMERGENCY",
      "ENGINE_FAILURE",
      "GATE_FAILURE",
      "MAINTENANCE",
      "RUNWAY_INSPECTION",
      "BIRD_STRIKE",
      "STRONG_WIND",
      "ORIGIN_DELAY",
      "DIVERSION",
    ] as const;
    const setups = [
      () => new Simulation({ schedule: [] }),
      () => new Simulation({ schedule: [arrival("A", 180), parked("P", "G1", 900), arrival("B", 500)] }),
      () => {
        const sim = new Simulation({ schedule: [arrival("F", 180), parked("D", "G2", 600)] });
        sim.command({ type: "CLEAR_TO_LAND", aircraftId: "F" });
        runUntil(sim, () => phaseOf(sim, "F") === "FINAL");
        sim.run(30);
        return sim;
      },
    ];
    for (const make of setups) {
      const listed = make().triggerable();
      for (const k of kinds) expect([k, make().triggerEvent(k)]).toEqual([k, listed.includes(k)]);
    }
  });

  it("rewards a fuel emergency landed in time", () => {
    const sim = new Simulation({ schedule: [arrival("E", 180)] });
    expect(sim.triggerEvent("FUEL_EMERGENCY")).toBe(true);
    expect(sim.snapshot().aircraft[0]!.emergency?.kind).toBe("FUEL");
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "E" });
    runUntil(sim, () => phaseOf(sim, "E") === "LANDING");
    expect(sim.get("E")!.emergency).toBeNull();
    expect(sim.stats.emergencyFailures).toBe(0);
  });

  it("penalises a fuel emergency left holding past its deadline", () => {
    const sim = new Simulation({ schedule: [arrival("E", 180)] });
    sim.triggerEvent("FUEL_EMERGENCY");
    runUntil(sim, () => sim.stats.emergencyFailures > 0, 400);
    expect(sim.stats.emergencyFailures).toBe(1);
    sim.run(100);
    expect(sim.stats.emergencyFailures).toBe(1);
  });

  it("takes a failed gate out of service, then restores it", () => {
    const sim = new Simulation({ schedule: [parked("P", "G1", 900), parked("Q", "G2", 900), parked("S", "G3", 900), arrival("A", 180)] });
    expect(sim.triggerEvent("GATE_FAILURE")).toBe(true);
    const snap = sim.snapshot();
    const broken = snap.gates.find((g) => g.outOfServiceUntil !== null)!;
    expect(broken.id).toBe("G4");
    expect(sim.command({ type: "ASSIGN_GATE", aircraftId: "A", gate: "G4" }).ok).toBe(false);
    runUntil(sim, () => sim.snapshot().gates.every((g) => g.outOfServiceUntil === null), 300);
    expect(sim.command({ type: "ASSIGN_GATE", aircraftId: "A", gate: "G4" }).ok).toBe(true);
  });

  it("maintenance extends the turnaround and revises the departure time", () => {
    const sim = new Simulation({ schedule: [{ ...parked("M", "G2", 200), startProgress: 0.2 }] });
    sim.run(1);
    expect(sim.triggerEvent("MAINTENANCE")).toBe(true);
    expect(sim.get("M")!.flight.std).toBeGreaterThan(200);
    expect(sim.triggerEvent("MAINTENANCE")).toBe(false);
  });

  it("an origin delay pushes back the arrival and keeps the schedule in order", () => {
    const sim = new Simulation({ schedule: [arrival("A", 400), arrival("B", 460)] });
    expect(sim.triggerEvent("ORIGIN_DELAY")).toBe(true);
    const upcoming = sim.snapshot().upcoming;
    expect(upcoming.some((f) => f.scheduled > 460)).toBe(true);
    runUntil(sim, () => sim.list().length === 2, 600);
  });

  it("is deterministic per seed with events on", () => {
    const run = () => {
      const sim = new Simulation({ seed: 5, randomEvents: true });
      sim.run(1500);
      const snap = sim.snapshot();
      return { weather: snap.weather, events: snap.events.map((e) => e.message), stats: snap.stats };
    };
    expect(run()).toEqual(run());
  });
});

describe("runway 27 layout", () => {
  const g = buildAirportGraph("27");
  const rw = RUNWAYS["27"];

  it("routes every runway 27 exit to every gate and every gate lane to HS27", () => {
    for (const exit of rw.exits) {
      for (const gate of Object.values(GATES)) {
        expect(g.findPath(exit.runwayNode, gate.node), `${exit.runwayNode}→${gate.node}`).not.toBeNull();
      }
    }
    for (const gate of Object.values(GATES)) expect(g.findPath(gate.laneNode, rw.holdShort)).not.toBeNull();
    expect(g.findPath(rw.holdShort, rw.lineUp)).not.toBeNull();
  });
});

describe("operational events", () => {
  it("a westerly gale turns the field to runway 27 once it is clear, and traffic uses it", () => {
    const sim = new Simulation({ schedule: [arrival("A", 180), parked("D", "G1", 400)] });
    sim.run(1);
    expect(sim.triggerEvent("STRONG_WIND")).toBe(true);
    sim.run(1);
    expect(sim.runwayChange?.to).toBe("27");
    expect(sim.availableCommands(sim.get("A")!)).not.toContain("CLEAR_TO_LAND");
    runUntil(sim, () => sim.runway === "27", 120);
    expect(sim.runwayChange).toBeNull();

    sim.command({ type: "ASSIGN_GATE", aircraftId: "A", gate: "G3" });
    expect(sim.command({ type: "CLEAR_TO_LAND", aircraftId: "A" }).ok).toBe(true);
    runUntil(sim, () => phaseOf(sim, "A") === "LANDING", 1200);
    const a = sim.get("A")!;
    expect(Math.cos(a.heading)).toBeLessThan(-0.99);
    expect(a.x).toBeGreaterThan(0);
    runUntil(sim, () => phaseOf(sim, "A") === "TURNAROUND", 600);

    sim.command({ type: "PUSHBACK", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "HOLD_SHORT", 600);
    expect(sim.get("D")!.x).toBeGreaterThan(1000);
    sim.command({ type: "CLEARED_FOR_TAKEOFF", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "CLIMB");
    // Rolled west from the 27 threshold.
    expect(sim.get("D")!.x).toBeLessThan(500);
    expect(Math.cos(sim.get("D")!.heading)).toBeLessThan(-0.99);
    runUntil(sim, () => sim.get("D") === undefined, 900);
    expect(sim.stats.departures).toBe(1);
    expect(sim.stats.runwayIncursions).toBe(0);
  });

  it("sends a departure already taxiing to the new runway's holding point", () => {
    const sim = new Simulation({ schedule: [parked("D", "G2", 100), arrival("A", 400)] });
    sim.run(1);
    sim.command({ type: "PUSHBACK", aircraftId: "D" });
    runUntil(sim, () => phaseOf(sim, "D") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "D" });
    runUntil(sim, () => sim.list().some((a) => !a.onGround));
    expect(sim.triggerEvent("STRONG_WIND")).toBe(true);
    runUntil(sim, () => sim.runway === "27", 200);
    runUntil(sim, () => phaseOf(sim, "D") === "HOLD_SHORT", 900);
    expect(sim.get("D")!.x).toBeGreaterThan(1000);
  });

  it("an engine failure stops on the runway for the fire crews, then vacates", () => {
    const sim = new Simulation({ schedule: [arrival("E", 180)] });
    sim.run(1);
    expect(sim.triggerEvent("ENGINE_FAILURE")).toBe(true);
    expect(sim.get("E")!.emergency?.kind).toBe("ENGINE");
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "E" });
    runUntil(sim, () => sim.get("E")!.emergency?.inspectUntil != null, 900);
    expect(phaseOf(sim, "E")).toBe("LANDING");
    expect(sim.get("E")!.speed).toBe(0);
    expect(sim.snapshot().runwayOccupiedBy).toContain("E");
    sim.run(20);
    expect(phaseOf(sim, "E")).toBe("LANDING");
    runUntil(sim, () => phaseOf(sim, "E") === "TAXI_IN", 120);
    expect(sim.get("E")!.emergency).toBeNull();
    expect(sim.stats.emergencyFailures).toBe(0);
  });

  it("a bird strike closes the runway after the aircraft vacates and lengthens its turnaround", () => {
    const sim = new Simulation({ schedule: [arrival("B", 180)] });
    sim.run(1);
    sim.command({ type: "ASSIGN_GATE", aircraftId: "B", gate: "G2" });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "B" });
    runUntil(sim, () => phaseOf(sim, "B") === "FINAL" && sim.get("B")!.alt < 200, 900);
    expect(sim.triggerEvent("BIRD_STRIKE")).toBe(true);
    expect(sim.runwayClosure).toBeNull();
    runUntil(sim, () => phaseOf(sim, "B") === "TAXI_IN");
    expect(sim.runwayClosure?.kind).toBe("BIRD_STRIKE");
    runUntil(sim, () => phaseOf(sim, "B") === "TURNAROUND", 600);
    const b = sim.get("B")!;
    expect(b.turnaroundTotal).toBeGreaterThan(b.perf.turnaround);
  });

  it("snow builds on the runway until it is closed for clearing, then reopens bare", () => {
    const sim = new Simulation({ schedule: [], weather: "SNOW" });
    runUntil(sim, () => sim.runwayClosure?.kind === "SNOW_REMOVAL", 400);
    expect(sim.runwaySnow).toBeGreaterThan(0.5);
    runUntil(sim, () => sim.runwayClosure === null, 120);
    expect(sim.runwaySnow).toBe(0);
  });

  it("snow on the runway lengthens the landing roll", () => {
    const roll = (snow: number) => {
      const sim = new Simulation({ schedule: [arrival("R", 180)] });
      sim.command({ type: "CLEAR_TO_LAND", aircraftId: "R" });
      runUntil(sim, () => phaseOf(sim, "R") === "FINAL" && sim.get("R")!.alt < 20);
      sim.runwaySnow = snow;
      runUntil(sim, () => phaseOf(sim, "R") === "LANDING");
      const t0 = sim.time;
      runUntil(sim, () => phaseOf(sim, "R") === "TAXI_IN");
      return sim.time - t0;
    };
    expect(roll(0.5)).toBeGreaterThan(roll(0) + 3);
  });

  it("adds de-icing to a turnaround while it snows", () => {
    const sim = new Simulation({ schedule: [{ ...parked("D", "G2", 600), startProgress: 0.3 }], weather: "SNOW" });
    sim.run(1);
    const d = sim.get("D")!;
    expect(d.deiceTime).toBeGreaterThan(0);
    const tasks = sim.snapshot().aircraft[0]!.turnaround!;
    expect(tasks.at(-1)!.key).toBe("DEICE");
    expect(tasks.at(-1)!.progress).toBe(0);
    runUntil(sim, () => phaseOf(sim, "D") === "READY", 600);
    expect(sim.snapshot().aircraft[0]!.turnaround!.every((t) => t.progress === 1)).toBe(true);
  });

  it("a diversion adds extra arrivals with their own callsigns", () => {
    const sim = new Simulation({ schedule: [arrival("A", 2000)] });
    sim.run(130);
    expect(sim.triggerEvent("DIVERSION")).toBe(true);
    runUntil(sim, () => sim.list().length >= 2, 300);
    const callsigns = sim.list().map((a) => a.callsign);
    expect(new Set(callsigns).size).toBe(callsigns.length);
    expect(sim.list().every((a) => a.phase === "APPROACH" || a.phase === "HOLDING")).toBe(true);
  });
});

describe("full day smoke test", () => {
  it.each([false, true])("runs a busy schedule with an auto-controller (events: %s)", (randomEvents) => {
    const sim = new Simulation({ seed: 11, randomEvents });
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
