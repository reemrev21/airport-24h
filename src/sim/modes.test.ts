import { describe, expect, it } from "vitest";
import { clockStart } from "./clock";
import { CLOCK_FACTOR } from "./constants";
import { Simulation } from "./engine";
import { SCENARIOS, STRIKES, buildSession, sessionOptions } from "./modes";
import { endlessRate, generateSchedule } from "./schedule";
import type { Stats } from "./types";

const GAME_MINUTE = 60 / CLOCK_FACTOR;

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

/** Runs with the engine's random events quiet, so only the autopilot's own decisions matter. */
function quiet(sim: Simulation): Simulation {
  const s = (sim as unknown as { state: { nextEventAt: number; nextWeatherAt: number } }).state;
  s.nextEventAt = Infinity;
  s.nextWeatherAt = Infinity;
  return sim;
}

describe("schedule options", () => {
  it("keeps the default day unchanged at density 1", () => {
    expect(generateSchedule(7, 6, { density: 1 })).toEqual(generateSchedule(7));
  });

  it("scales traffic with density", () => {
    const base = generateSchedule(7, 6).filter((f) => f.sta !== null).length;
    const busy = generateSchedule(7, 6, { density: 2 }).filter((f) => f.sta !== null).length;
    expect(busy).toBeGreaterThan(base * 1.6);
  });

  it("endless traffic keeps building", () => {
    expect(endlessRate(10)).toBeGreaterThan(endlessRate(0));
    const flights = generateSchedule(3, 6, { hours: 30, rate: endlessRate });
    const late = flights.filter((f) => f.sta !== null && f.sta > 20 * 360).length;
    expect(late).toBeGreaterThan(0);
  });
});

describe("game setups", () => {
  it("starts the clock at the chosen hour", () => {
    const sim = new Simulation(sessionOptions({ mode: "observe", seed: 2, startHour: 21 }));
    const snap = sim.snapshot();
    expect(snap.clockStart).toBe(21 * 60);
    expect(snap.clockMinutes).toBe(21 * 60);
    expect(clockStart()).toBe(21 * 60);
    expect(snap.session.mode).toBe("observe");
    expect(snap.session.autopilot).toBe(true);
  });

  it("sets up each scenario with its weather and start hour", () => {
    for (const sc of SCENARIOS) {
      const sim = new Simulation(sessionOptions({ mode: "scenario", seed: 5, scenario: sc.id }));
      expect(sim.weather.kind).toBe(sc.weather);
      expect(sim.snapshot().clockStart).toBe(sc.startHour * 60);
      expect(sim.snapshot().session.endsAt).toBe(sc.duration * GAME_MINUTE);
      expect(sim.snapshot().session.goals.length).toBe(sc.goals.length);
    }
  });

  it("fires a scenario's scripted emergency", () => {
    const sim = new Simulation(sessionOptions({ mode: "scenario", seed: 5, scenario: "mayday" }));
    sim.run(60);
    expect(sim.list().some((a) => a.emergency?.kind === "FUEL")).toBe(true);
  });

  it("changes the weather on a scenario's script", () => {
    const sim = new Simulation(sessionOptions({ mode: "scenario", seed: 5, scenario: "storm" }));
    sim.run(130);
    expect(sim.weather.kind).toBe("STORM");
    sim.run(480);
    expect(sim.weather.kind).toBe("RAIN");
  });

  it("brings unscheduled arrivals into the diversion scenario", () => {
    const opts = sessionOptions({ mode: "scenario", seed: 5, scenario: "divert" });
    const sim = new Simulation({ ...opts, autopilot: true });
    const before = (sim as unknown as { state: { schedule: unknown[] } }).state.schedule.length;
    // The second wave waits until the sky has room for it.
    sim.run(700);
    expect((sim as unknown as { state: { schedule: unknown[] } }).state.schedule.length).toBeGreaterThanOrEqual(before + 4);
  });

  it("reports a bird strike in the bird scenario", () => {
    const opts = sessionOptions({ mode: "scenario", seed: 5, scenario: "birds" });
    const sim = new Simulation({ ...opts, autopilot: true });
    let struck = false;
    for (let i = 0; i < 60 && !struck; i++) {
      sim.run(5);
      struck = sim.list().some((a) => a.birdStrike);
    }
    expect(struck).toBe(true);
  });

  it("keeps the weather fixed in a scenario", () => {
    const sim = new Simulation(sessionOptions({ mode: "scenario", seed: 5, scenario: "fog" }));
    sim.run(900);
    expect(sim.weather.kind).toBe("FOG");
  });
});

describe("session rules", () => {
  const fog = buildSession({ mode: "scenario", seed: 1, scenario: "fog" }).rules;
  const end = fog.endsAt!;

  it("keeps a scenario open while there is time left", () => {
    const r = fog.evaluate(stats({ completedMovements: 3, onTimeMovements: 3 }), end / 2);
    expect(r.result).toBeNull();
    expect(r.goals.every((g) => g.state !== "failed")).toBe(true);
  });

  it("wins a scenario that meets every goal by the end", () => {
    const r = fog.evaluate(stats({ completedMovements: 10, onTimeMovements: 8 }), end);
    expect(r.result?.outcome).toBe("won");
  });

  it("loses a scenario on a missed goal at the end", () => {
    const r = fog.evaluate(stats({ completedMovements: 10, onTimeMovements: 5 }), end);
    expect(r.result?.outcome).toBe("lost");
  });

  it("loses a scenario at once on a collision or too many incidents", () => {
    expect(fog.evaluate(stats({ collisions: 1 }), 10).result?.outcome).toBe("lost");
    expect(fog.evaluate(stats({ separationLosses: 2 }), 10).result?.outcome).toBe("lost");
  });

  it("ends an endless run on the third strike", () => {
    const endless = buildSession({ mode: "endless", seed: 1 }).rules;
    expect(endless.evaluate(stats({ separationLosses: STRIKES - 1 }), 100).result).toBeNull();
    expect(endless.evaluate(stats({ separationLosses: STRIKES }), 100).result?.outcome).toBe("over");
  });

  it("stops the simulation when the session is decided", () => {
    const sim = new Simulation(sessionOptions({ mode: "scenario", seed: 1, scenario: "fog" }));
    (sim as unknown as { stats: Stats }).stats.collisions = 1;
    sim.step(0.1);
    const t = sim.time;
    sim.run(10);
    expect(sim.time).toBe(t);
    expect(sim.snapshot().session.result?.outcome).toBe("lost");
  });
});

describe("automatic controller", () => {
  it("runs a busy morning without a collision or runway incursion", () => {
    for (const [seed, hour] of [
      [3, 9],
      [5, 7],
      [8, 18],
    ] as const) {
      const sim = quiet(new Simulation(sessionOptions({ mode: "observe", seed, startHour: hour })));
      sim.run(360 * 6);
      const st = sim.snapshot().stats;
      expect(st.collisions, `seed ${seed}`).toBe(0);
      expect(st.runwayIncursions, `seed ${seed}`).toBe(0);
      expect(st.separationLosses, `seed ${seed}`).toBeLessThanOrEqual(2);
      expect(st.arrivals, `seed ${seed}`).toBeGreaterThanOrEqual(8);
      expect(st.departures, `seed ${seed}`).toBeGreaterThanOrEqual(6);
    }
  });

  it("copes with weather and random events without a collision", () => {
    for (const [seed, hour] of [
      [1, 6],
      [2, 17],
    ] as const) {
      const sim = new Simulation(sessionOptions({ mode: "observe", seed, startHour: hour }));
      sim.run(360 * 6);
      const st = sim.snapshot().stats;
      expect(st.collisions, `seed ${seed}`).toBe(0);
      expect(st.runwayIncursions, `seed ${seed}`).toBe(0);
      expect(st.completedMovements, `seed ${seed}`).toBeGreaterThanOrEqual(12);
    }
  });

  it("can be switched on and off mid-session", () => {
    const sim = quiet(new Simulation({ seed: 3 }));
    expect(sim.autopilotOn).toBe(false);
    sim.setAutopilot(true);
    sim.run(360 * 2);
    expect(sim.snapshot().stats.arrivals).toBeGreaterThan(2);
    sim.setAutopilot(false);
    expect(sim.snapshot().session.autopilot).toBe(false);
  });
});
