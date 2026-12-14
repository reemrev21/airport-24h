import { describe, expect, it } from "vitest";
import { tx } from "@/i18n/text";
import { airportLayout, drawableEdges } from "./airport";
import {
  FACILITIES,
  airportRank,
  buyFacility,
  cannotBuy,
  isCareerProfile,
  newCareer,
  planShift,
  settleShift,
} from "./career";
import { Simulation } from "./engine";
import { evaluateSession } from "./evaluation";
import { sessionOptions } from "./modes";
import { AIRLINES, type ScheduledFlight, fleetFor, generateSchedule } from "./schedule";
import type { Phase, Stats } from "./types";

function stats(over: Partial<Stats> = {}): Stats {
  return {
    arrivals: 0,
    departures: 0,
    onTimeMovements: 0,
    completedMovements: 0,
    totalDelay: 0,
    collisions: 0,
    runwayIncursions: 0,
    separationLosses: 0,
    emergencyFailures: 0,
    emergencyLandings: 0,
    score: 0,
    ...over,
  };
}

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

function runUntil(sim: Simulation, predicate: () => boolean, maxSeconds = 900): void {
  const end = sim.time + maxSeconds;
  while (!predicate() && sim.time < end) sim.step(0.1);
  if (!predicate()) throw new Error(`condition not reached by t=${sim.time.toFixed(1)}`);
}

const phaseOf = (sim: Simulation, id: string): Phase | undefined => sim.get(id)?.phase;

describe("airport layouts", () => {
  const big = airportLayout({ extraGates: true, heavyGate: true });

  it("adds gates G5 and G6 with the terminal extension", () => {
    expect(airportLayout().gateIds).toEqual(["G1", "G2", "G3", "G4"]);
    expect(big.gateIds).toEqual(["G1", "G2", "G3", "G4", "G5", "G6"]);
    expect(big.heavyGate).toBe("G2");
    expect(big.gates.G2.heavy).toBe(true);
    expect(big.gates.G1.heavy).toBe(false);
  });

  it("routes every exit to every gate and every gate to the holding point, both directions", () => {
    const ends = { "09": { exits: ["X3R", "X4R", "X5R"], hold: "HS09" }, "27": { exits: ["W3R", "W4R", "W5R"], hold: "HS27" } };
    for (const rw of ["09", "27"] as const) {
      const g = big.graphs[rw];
      for (const gate of Object.values(big.gates)) {
        for (const exit of ends[rw].exits) expect(g.findPath(exit, gate.node), `${rw} ${exit}→${gate.id}`).not.toBeNull();
        expect(g.findPath(gate.laneNode, ends[rw].hold), `${rw} ${gate.id}→hold`).not.toBeNull();
      }
      expect(g.findPath(ends[rw].exits[0]!, big.wait[rw])).not.toBeNull();
    }
  });

  it("draws the extended apron", () => {
    expect(drawableEdges(big).length).toBeGreaterThan(drawableEdges().length);
  });
});

describe("new aircraft and facilities", () => {
  it("only parks an A380 at the code F stand", () => {
    const sim = new Simulation({ schedule: [arrival("J", 180, "A380")], facilities: ["EXTRA_GATES", "HEAVY_GATE"] });
    const no = sim.command({ type: "ASSIGN_GATE", aircraftId: "J", gate: "G5" });
    expect(no.ok).toBe(false);
    expect(no.reason).toEqual(tx("sim.gate.heavyOnly", { gate: "G5" }));
    expect(sim.command({ type: "ASSIGN_GATE", aircraftId: "J", gate: "G2" }).ok).toBe(true);
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "J" });
    runUntil(sim, () => phaseOf(sim, "J") === "TURNAROUND", 1500);
  });

  it("refuses a gate the airport doesn't have", () => {
    const sim = new Simulation({ schedule: [arrival("K", 180)] });
    expect(sim.command({ type: "ASSIGN_GATE", aircraftId: "K", gate: "G6" }).ok).toBe(false);
  });

  it("taxis in and out of the new gates", () => {
    const sim = new Simulation({ schedule: [arrival("N", 180, "B787")], facilities: ["EXTRA_GATES"] });
    sim.command({ type: "CLEAR_TO_LAND", aircraftId: "N" });
    sim.command({ type: "ASSIGN_GATE", aircraftId: "N", gate: "G6" });
    runUntil(sim, () => phaseOf(sim, "N") === "TURNAROUND", 1500);
    runUntil(sim, () => phaseOf(sim, "N") === "READY");
    sim.command({ type: "PUSHBACK", aircraftId: "N" });
    runUntil(sim, () => phaseOf(sim, "N") === "AWAITING_TAXI");
    sim.command({ type: "TAXI_TO_RUNWAY", aircraftId: "N" });
    runUntil(sim, () => phaseOf(sim, "N") === "HOLD_SHORT");
  });

  it("more ground crew shortens the turnaround", () => {
    const base = new Simulation({ schedule: [arrival("T", 180)] });
    const crew = new Simulation({ schedule: [arrival("T", 180)], facilities: ["GROUND_CREW"] });
    expect(crew.get("T")!.turnaroundTotal).toBeLessThan(base.get("T")!.turnaroundTotal);
  });

  it("rapid exits get a landing off the runway sooner", () => {
    const vacate = (facilities: ("RAPID_EXITS")[]) => {
      const sim = new Simulation({ schedule: [arrival("R", 180, "B777")], facilities });
      sim.command({ type: "CLEAR_TO_LAND", aircraftId: "R" });
      sim.command({ type: "ASSIGN_GATE", aircraftId: "R", gate: "G3" });
      runUntil(sim, () => phaseOf(sim, "R") === "LANDING", 1200);
      const t = sim.time;
      runUntil(sim, () => phaseOf(sim, "R") === "TAXI_IN");
      return sim.time - t;
    };
    expect(vacate(["RAPID_EXITS"])).toBeLessThan(vacate([]));
  });

  it("autopilot runs a grown airport with A380 traffic", () => {
    const facilities = ["EXTRA_GATES", "HEAVY_GATE", "RAPID_EXITS"] as const;
    const schedule = generateSchedule(9, 7, { density: 1.3, hours: 4, fleet: fleetFor({ growth: 1, heavyGate: true }) });
    const sim = new Simulation({ seed: 9, schedule, facilities: [...facilities], autopilot: true });
    sim.run(1800);
    const heavy = sim.list().filter((a) => a.perf.code === "A380" && a.gate);
    expect(heavy.every((a) => a.gate === "G2")).toBe(true);
    expect(sim.stats.collisions).toBe(0);
    expect(sim.stats.completedMovements).toBeGreaterThan(8);
  });
});

describe("evaluation", () => {
  it("grades a clean, punctual, full shift S", () => {
    const e = evaluateSession(stats({ completedMovements: 20, onTimeMovements: 20 }), 20);
    expect(e.grade).toBe("S");
    expect(e.parts.map((p) => p.key)).toEqual(["safety", "punctuality", "throughput"]);
  });

  it("grades down for incidents, delays and missed traffic", () => {
    const e = evaluateSession(
      stats({ completedMovements: 10, onTimeMovements: 5, separationLosses: 2, totalDelay: 10 * 300 }),
      20,
    );
    expect(["C", "D"]).toContain(e.grade);
  });

  it("gives an idle controller a D and a thin shift no better than C", () => {
    const idle = evaluateSession(stats({ emergencyFailures: 1 }), 10);
    expect(idle.grade).toBe("D");
    expect(idle.parts.find((p) => p.key === "punctuality")!.score).toBe(0);
    const thin = evaluateSession(stats({ completedMovements: 4, onTimeMovements: 4 }), 10);
    expect(thin.grade).toBe("C");
  });

  it("never grades a collision above D", () => {
    expect(evaluateSession(stats({ completedMovements: 20, onTimeMovements: 20, collisions: 1 }), 20).grade).toBe("D");
  });

  it("counts emergency handling only when there was one", () => {
    const e = evaluateSession(stats({ completedMovements: 8, onTimeMovements: 8, emergencyLandings: 1, emergencyFailures: 1 }), 8);
    expect(e.parts.find((p) => p.key === "emergency")?.score).toBe(50);
  });

  it("appears in the snapshot once a session ends", () => {
    const profile = newCareer(3);
    const plan = { ...planShift(profile), minutes: 10 };
    const sim = new Simulation(sessionOptions({ mode: "career", seed: 3, plan, facilities: [] }));
    expect(sim.snapshot().session.evaluation).toBeNull();
    sim.run(10 * 6 + 1);
    const session = sim.snapshot().session;
    expect(session.result?.outcome).toBe("over");
    expect(session.evaluation?.grade).toMatch(/[SABCD]/);
  });
});

describe("career", () => {
  it("plans each day the same way from the same seed, and harder later", () => {
    const p = newCareer(42);
    expect(planShift(p)).toEqual(planShift(p));
    expect(planShift(p).weather).toBe("CLEAR");
    expect(planShift({ ...p, day: 8 }).density).toBeGreaterThan(planShift(p).density);
  });

  it("pays by grade and moves on a day", () => {
    const p = newCareer(1);
    const plan = planShift(p);
    const st = stats({ completedMovements: 12, onTimeMovements: 12 });
    const { profile, pay, shift } = settleShift(p, plan, evaluateSession(st, 12), st);
    expect(profile.day).toBe(2);
    expect(pay.total).toBe(pay.base + 12 * 25);
    expect(profile.funds).toBe(pay.total);
    expect(profile.history).toEqual([shift]);
  });

  it("pays no grade pay for a shift that handled nothing", () => {
    const st = stats({});
    const p = newCareer(1);
    expect(settleShift(p, planShift(p), evaluateSession(st, 2), st).pay.total).toBe(0);
  });

  it("pays nothing for a shift that ended in a collision", () => {
    const st = stats({ completedMovements: 12, collisions: 1 });
    const p = newCareer(1);
    expect(settleShift(p, planShift(p), evaluateSession(st, 12), st).pay.total).toBe(0);
  });

  it("buys facilities with funds, in order, and grows the airport's rank", () => {
    let p = { ...newCareer(1), funds: 20000 };
    expect(cannotBuy(p, "HEAVY_GATE")).toEqual(tx("mode.career.requires", { name: tx("mode.facility.EXTRA_GATES.name") }));
    expect(airportRank(p.facilities).tier).toBe(1);
    for (const f of FACILITIES) p = buyFacility(p, f.id);
    expect(p.facilities.length).toBe(FACILITIES.length);
    expect(p.funds).toBe(20000 - FACILITIES.reduce((s, f) => s + f.cost, 0));
    expect(airportRank(p.facilities)).toEqual({ tier: 3, name: tx("mode.rank.3") });
    expect(cannotBuy(p, "CAT3")).toEqual(tx("mode.career.built"));
  });

  it("refuses a purchase it can't afford", () => {
    const p = newCareer(1);
    expect(cannotBuy(p, "GROUND_CREW")).toEqual(tx("mode.career.noFunds"));
    expect(buyFacility(p, "GROUND_CREW")).toBe(p);
  });

  it("recognises a stored profile and rejects junk", () => {
    expect(isCareerProfile(newCareer(1))).toBe(true);
    expect(isCareerProfile({ version: 1, seed: 1, day: 0 })).toBe(false);
    expect(isCareerProfile({ ...newCareer(1), facilities: ["MONORAIL"] })).toBe(false);
    expect(isCareerProfile(null)).toBe(false);
  });

  it("sets up a shift on the airport's own layout", () => {
    const p = { ...newCareer(5), facilities: ["EXTRA_GATES" as const] };
    const sim = new Simulation(sessionOptions({ mode: "career", seed: 5, plan: planShift(p), facilities: p.facilities }));
    const snap = sim.snapshot();
    expect(snap.gates.map((g) => g.id)).toEqual(["G1", "G2", "G3", "G4", "G5", "G6"]);
    expect(snap.facilities).toEqual(["EXTRA_GATES"]);
    expect(snap.session.mode).toBe("career");
    expect(snap.session.endsAt).toBe(120 * 6);
  });
});
