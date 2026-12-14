import { describe, expect, it } from "vitest";
import type { Stats } from "@/sim/types";
import { adviceFor } from "./advice";

const clean: Stats = {
  arrivals: 5,
  departures: 5,
  onTimeMovements: 10,
  completedMovements: 10,
  totalDelay: 0,
  collisions: 0,
  runwayIncursions: 0,
  separationLosses: 0,
  emergencyFailures: 0,
  emergencyLandings: 0,
  score: 1000,
};

describe("result advice", () => {
  it("says nothing after a clean run", () => {
    expect(adviceFor(clean, "endless")).toBeNull();
  });

  it("puts safety before punctuality", () => {
    const messy = { ...clean, onTimeMovements: 2, runwayIncursions: 1, collisions: 1 };
    expect(adviceFor(messy, "endless")).toBe("collision");
    expect(adviceFor({ ...messy, collisions: 0 }, "endless")).toBe("incursion");
    expect(adviceFor({ ...clean, separationLosses: 1, emergencyFailures: 1 }, "career")).toBe("separation");
    expect(adviceFor({ ...clean, emergencyFailures: 1 }, "scenario")).toBe("emergency");
  });

  it("points at punctuality below 80% on time", () => {
    expect(adviceFor({ ...clean, onTimeMovements: 7 }, "endless")).toBe("onTime");
    expect(adviceFor({ ...clean, onTimeMovements: 8 }, "endless")).toBeNull();
  });

  it("notices a run with no flights handled", () => {
    expect(adviceFor({ ...clean, onTimeMovements: 0, completedMovements: 0 }, "endless")).toBe("noFlights");
  });

  it("stays quiet in modes without a score", () => {
    const bad = { ...clean, collisions: 1 };
    for (const m of ["tutorial", "sandbox", "observe"] as const) expect(adviceFor(bad, m)).toBeNull();
  });
});
