import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newCareer, planShift } from "@/sim/career";
import { evaluateSession } from "@/sim/evaluation";
import type { Stats } from "@/sim/types";
import { loadCareer, resetCareer, saveCareer, settleSaved } from "./careerSave";
import { createFleet, depot } from "./groundService";
import { loadBest, submitRun } from "./records";
import { memoryStore, setSavesForTests } from "./storage";
import { BASE_LAYOUT, airportLayout } from "@/sim/airport";

const STATS: Stats = {
  arrivals: 5,
  departures: 4,
  onTimeMovements: 8,
  completedMovements: 9,
  totalDelay: 0,
  collisions: 0,
  runwayIncursions: 0,
  separationLosses: 0,
  emergencyFailures: 0,
  emergencyLandings: 0,
  score: 900,
};

describe("saves", () => {
  beforeEach(() => setSavesForTests(memoryStore()));
  afterEach(() => setSavesForTests(null));

  it("keeps the best endless run", async () => {
    expect(await loadBest()).toBeNull();
    expect(await submitRun({ movements: 10, minutes: 90, score: 800 })).toEqual({ previous: null, isBest: true });
    const worse = await submitRun({ movements: 8, minutes: 120, score: 900 });
    expect(worse.isBest).toBe(false);
    expect(await loadBest()).toEqual({ movements: 10, minutes: 90, score: 800 });
  });

  it("starts a career when none is saved and keeps the one that is", async () => {
    const fresh = await loadCareer(42);
    expect(fresh).toEqual(newCareer(42));
    await saveCareer({ ...fresh, funds: 1234 });
    expect((await loadCareer(7)).funds).toBe(1234);
    expect(await resetCareer(9)).toEqual(newCareer(9));
    expect((await loadCareer(1)).seed).toBe(9);
  });

  it("pays a shift into the saved career exactly once", async () => {
    const profile = newCareer(5);
    await saveCareer(profile);
    const plan = planShift(profile);
    const evaluation = evaluateSession(STATS, 10);
    const first = await settleSaved(plan, evaluation, STATS);
    expect(first).not.toBeNull();
    expect(first!.profile.day).toBe(2);
    expect(first!.profile.funds).toBe(first!.pay.total);
    // The same shift again (a result screen shown twice) pays nothing more.
    expect(await settleSaved(plan, evaluation, STATS)).toBeNull();
    expect((await loadCareer(0)).funds).toBe(first!.pay.total);
  });

  it("ignores a saved value that isn't a career", async () => {
    const store = memoryStore();
    setSavesForTests(store);
    await store.set("career", { version: 99 });
    expect(await loadCareer(3)).toEqual(newCareer(3));
  });
});

describe("ground fleet on an extended terminal", () => {
  it("has vehicles for every gate of the layout, all parked inside the podium", () => {
    const layout = airportLayout({ extraGates: true, heavyGate: true });
    const fleet = createFleet(layout.gateIds);
    expect(new Set(fleet.map((v) => v.gate))).toEqual(new Set(layout.gateIds));
    expect(createFleet().length).toBe((fleet.length / layout.gateIds.length) * BASE_LAYOUT.gateIds.length);
    for (const v of fleet) expect(Math.abs(depot(v.gate, v.role).x)).toBeLessThanOrEqual(465);
  });
});
