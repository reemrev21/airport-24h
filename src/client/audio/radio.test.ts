import { describe, expect, it } from "vitest";
import { Simulation } from "@/sim/engine";
import { AIRLINES, type ScheduledFlight } from "@/sim/schedule";
import type { Command } from "@/sim/types";
import { Frequency, RadioDirector, commandExchange, spokenCallsign, spokenWind, type Transmission } from "./radio";

const SOLARIA = AIRLINES.find((a) => a.code === "SLR")!;

function flight(id: string, over: Partial<ScheduledFlight>): ScheduledFlight {
  return {
    id,
    type: "A320",
    airline: SOLARIA,
    arrivalCallsign: "SLR1509",
    departureCallsign: "SLR1510",
    origin: "HKG",
    destination: "PVG",
    sta: 180,
    std: 600,
    spawnTime: 0,
    ...over,
  };
}

/** Steps the simulation, letting a director listen to each snapshot. */
function listen(sim: Simulation, director: RadioDirector, seconds: number, until?: () => boolean): string[] {
  const said: string[] = [];
  const end = sim.time + seconds;
  while (sim.time < end && !until?.()) {
    sim.step(0.25);
    for (const group of director.observe(sim.snapshot())) said.push(...group.map((t) => t.text));
  }
  return said;
}

function command(sim: Simulation, director: RadioDirector, c: Command): string[] {
  const before = sim.snapshot();
  expect(sim.command(c).ok).toBe(true);
  return director.command(c, before).map((t) => t.text);
}

describe("phraseology", () => {
  it("speaks callsigns with the carrier's telephony and ICAO digits", () => {
    expect(spokenCallsign("SLR1509")).toBe("Solaria one fife zero niner");
    expect(spokenCallsign("KST83")).toBe("Kestrel eight tree");
    expect(spokenCallsign("ZZZ1")).toBe("zulu zulu zulu one");
  });

  it("reads wind as three-digit direction and knots", () => {
    expect(spokenWind({ kind: "CLEAR", windFrom: 283, windSpeed: 32.4, visibility: 10000 })).toBe(
      "wind two eight zero degrees, tree two knots",
    );
    expect(spokenWind({ kind: "CLEAR", windFrom: 2, windSpeed: 12, visibility: 10000 })).toBe(
      "wind tree six zero degrees, one two knots",
    );
    expect(spokenWind({ kind: "CLEAR", windFrom: 90, windSpeed: 1, visibility: 10000 })).toBe("wind calm");
  });

  it("pairs each instruction with a readback naming the same runway", () => {
    const weather = { kind: "CLEAR" as const, windFrom: 270, windSpeed: 14, visibility: 10000 };
    const [atc, pilot] = commandExchange({ type: "CLEARED_FOR_TAKEOFF", aircraftId: "x" }, { callsign: "PGN42" }, {
      runway: "27",
      weather,
    });
    expect(atc.speaker).toBe("atc");
    expect(atc.text).toBe("Penguin four two, wind two seven zero degrees, one four knots, runway two seven, cleared for takeoff.");
    expect(pilot.speaker).toBe("pilot");
    expect(pilot.text).toBe("Cleared for takeoff runway two seven, Penguin four two.");
    const [, gate] = commandExchange({ type: "ASSIGN_GATE", aircraftId: "x", gate: "G3" }, { callsign: "PGN42" }, {
      runway: "09",
      weather,
    });
    expect(gate.text).toBe("Gate tree, Penguin four two.");
  });
});

describe("radio director", () => {
  it("calls in a new arrival and stays quiet about changes the controller ordered", () => {
    const sim = new Simulation({ schedule: [flight("A", { spawnTime: 3, sta: 183 })] });
    const director = new RadioDirector();
    // The first snapshot is only a baseline.
    expect(director.observe(sim.snapshot())).toEqual([]);
    expect(listen(sim, director, 6)).toEqual(["Tower, Solaria one fife zero niner, with you on the approach."]);

    expect(command(sim, director, { type: "HOLD", aircraftId: "A" })).toEqual([
      "Solaria one fife zero niner, hold as published, expect further clearance.",
      "Holding as published, Solaria one fife zero niner.",
    ]);
    // Entering the hold it was told to fly is not news.
    const after = listen(sim, director, 30);
    expect(after.filter((t) => t.includes("hold"))).toEqual([]);
  });

  it("reports entering the hold when nobody cleared it to land", () => {
    const sim = new Simulation({ schedule: [flight("A", { spawnTime: 3, sta: 183 })] });
    const director = new RadioDirector();
    director.observe(sim.snapshot());
    const said = listen(sim, director, 900, () => sim.get("A")?.phase === "HOLDING").concat(listen(sim, director, 1));
    expect(said).toContain("Solaria one fife zero niner, no landing clearance, entering the hold.");
  });

  it("follows a departure from the gate to the handoff", () => {
    const sim = new Simulation({
      schedule: [flight("D", { sta: null, std: 60, startGate: "G2", startProgress: 1 })],
    });
    const director = new RadioDirector();
    director.observe(sim.snapshot());
    const said = listen(sim, director, 120, () => sim.get("D")?.phase === "READY");
    said.push(...listen(sim, director, 1));
    expect(said.join("|")).toContain("Ground, Solaria one fife one zero, at gate two, ready for push and start.");

    command(sim, director, { type: "PUSHBACK", aircraftId: "D" });
    expect(listen(sim, director, 300, () => sim.get("D")?.phase === "AWAITING_TAXI").concat(listen(sim, director, 1))).toContain(
      "Solaria one fife one zero, ready to taxi.",
    );
    command(sim, director, { type: "TAXI_TO_RUNWAY", aircraftId: "D" });
    expect(listen(sim, director, 600, () => sim.get("D")?.phase === "HOLD_SHORT").concat(listen(sim, director, 1))).toContain(
      "Solaria one fife one zero, holding short runway zero niner, ready for departure.",
    );
    command(sim, director, { type: "CLEARED_FOR_TAKEOFF", aircraftId: "D" });
    const out = listen(sim, director, 900, () => sim.get("D") === undefined).concat(listen(sim, director, 1));
    expect(out).toEqual([
      "Solaria one fife one zero, contact departure, good day.",
      "Departure, Solaria one fife one zero, good day.",
    ]);
  });

  it("declares mayday when an emergency starts", () => {
    const sim = new Simulation({ schedule: [flight("A", { spawnTime: 0, sta: 400 })] });
    const director = new RadioDirector();
    listen(sim, director, 3);
    expect(sim.triggerEvent("ENGINE_FAILURE")).toBe(true);
    const said = listen(sim, director, 1);
    expect(said).toEqual(["Mayday, mayday, mayday, Solaria one fife zero niner, engine failure, request priority landing."]);
  });
});

describe("frequency", () => {
  const t = (text: string, priority: number): Transmission => ({ speaker: "pilot", text, callsign: "X1", priority });

  it("sends the most important call first and drops the least important exchange whole", () => {
    const f = new Frequency(4, 15);
    f.push([t("low 1", 1)], 0);
    f.push([{ ...t("atc", 3), speaker: "atc" }, t("readback", 3)], 0);
    f.push([t("low 2", 1)], 0);
    f.push([t("mayday", 4)], 0);
    expect(f.length).toBe(4);
    expect([f.next(0)?.text, f.next(0)?.text, f.next(0)?.text, f.next(0)?.text]).toEqual([
      "mayday",
      "atc",
      "readback",
      "low 2",
    ]);
    // A pair that doesn't fit drops the low-priority calls, never half of itself.
    f.push([t("low", 1)], 0);
    f.push([t("low", 1)], 0);
    f.push([t("a", 3), t("b", 3)], 0);
    f.push([t("c", 3), t("d", 3)], 0);
    expect([f.next(0)?.text, f.next(0)?.text, f.next(0)?.text, f.next(0)?.text]).toEqual(["a", "b", "c", "d"]);
  });

  it("skips calls that waited too long", () => {
    const f = new Frequency(4, 15);
    f.push([t("stale", 1)], 0);
    f.push([t("fresh", 1)], 10);
    expect(f.next(20)?.text).toBe("fresh");
    expect(f.next(20)).toBeNull();
  });
});
