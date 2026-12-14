import { describe, expect, it } from "vitest";
import { Simulation } from "@/sim/engine";
import { TUTORIAL_ARRIVAL, TUTORIAL_DEPARTURE, sessionOptions } from "@/sim/modes";
import { words } from "@/i18n/format";
import type { SimSnapshot } from "@/sim/types";
import { COACH_STEPS, type CoachStepId, closedSyllable, coachFocus, coachStep } from "./tutorial";

function view(snap: SimSnapshot, selectedId: string | null, welcomed = true) {
  return { aircraft: snap.aircraft, selectedId, runway: snap.runway, welcomed };
}

/** Plays the tutorial doing exactly what the coach asks; returns the steps seen and the result. */
function playThrough(seed: number) {
  const sim = new Simulation(sessionOptions({ mode: "tutorial", seed }));
  let selected: string | null = null;
  const seen: CoachStepId[] = [];
  for (let i = 0; i < 4000; i++) {
    const snap = sim.snapshot();
    if (snap.session.result) return { seen, result: snap.session.result, stats: snap.stats };
    const coach = coachStep(view(snap, selected));
    if (seen.at(-1) !== coach.step) seen.push(coach.step);
    const todo = coach.todo;
    if (todo?.kind === "select") selected = todo.aircraftId;
    else if (todo?.kind === "command") expect(sim.command({ type: todo.command, aircraftId: todo.aircraftId }).ok).toBe(true);
    else if (todo?.kind === "gate") {
      const free = snap.gates.find((g) => !g.occupiedBy && !g.reservedBy && g.outOfServiceUntil === null)!;
      expect(sim.command({ type: "ASSIGN_GATE", aircraftId: todo.aircraftId, gate: free.id }).ok).toBe(true);
    }
    sim.step(0.5);
  }
  throw new Error("tutorial did not finish");
}

describe("tutorial coach", () => {
  it.each([1, 2, 3])("walks a player through to a won session (seed %i)", (seed) => {
    const { seen, result, stats } = playThrough(seed);
    expect(result.outcome).toBe("won");
    expect(stats.collisions + stats.runwayIncursions + stats.separationLosses).toBe(0);
    // Every step after the welcome shows up, in order, and none comes back.
    const order = [...COACH_STEPS, "done"];
    const at = seen.map((s) => order.indexOf(s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(new Set(seen).size).toBe(seen.length);
    for (const s of COACH_STEPS.slice(1)) expect(seen).toContain(s);
  });

  it("starts with the welcome card and points at the arrival's strip next", () => {
    const sim = new Simulation(sessionOptions({ mode: "tutorial", seed: 4 }));
    sim.step(10);
    const snap = sim.snapshot();
    expect(coachStep(view(snap, null, false)).todo).toEqual({ kind: "ack" });
    const next = coachStep(view(snap, null));
    expect(next.step).toBe("clear");
    expect(next.todo).toEqual({ kind: "select", aircraftId: TUTORIAL_ARRIVAL });
    expect(coachFocus(next.todo)).toEqual([`.strip[data-aircraft="${TUTORIAL_ARRIVAL}"]`]);
    const selected = coachStep(view(snap, TUTORIAL_ARRIVAL));
    expect(selected.todo).toEqual({ kind: "command", aircraftId: TUTORIAL_ARRIVAL, command: "CLEAR_TO_LAND" });
    expect(words("ko", selected.body)).toContain("CLEARED TO LAND");
    expect(words("en", selected.body)).toContain("CLEARED TO LAND");
  });

  it("has only the two tutorial flights, the departure parked at G1", () => {
    const sim = new Simulation(sessionOptions({ mode: "tutorial", seed: 5 }));
    sim.step(10);
    const snap = sim.snapshot();
    expect(snap.aircraft.map((a) => a.id).sort()).toEqual([TUTORIAL_ARRIVAL, TUTORIAL_DEPARTURE]);
    expect(snap.aircraft.find((a) => a.id === TUTORIAL_DEPARTURE)!.gate).toBe("G1");
    expect(snap.session.mode).toBe("tutorial");
    expect(snap.session.autopilot).toBe(false);
  });

  it("picks the particle by how the callsign ends when read aloud", () => {
    expect(closedSyllable("PGN215")).toBe(false); // 오
    expect(closedSyllable("PGN101")).toBe(true); // 일
    expect(closedSyllable("PGN216")).toBe(true); // 육
    expect(closedSyllable("출발기")).toBe(false);
    expect(closedSyllable("활주로 진입")).toBe(true);
  });

  it("words each card in both languages, with the Korean particle following the callsign", () => {
    const sim = new Simulation(sessionOptions({ mode: "tutorial", seed: 4 }));
    sim.step(10);
    const snap = sim.snapshot();
    const arr = snap.aircraft.find((a) => a.id === TUTORIAL_ARRIVAL)!;
    const coach = coachStep(view(snap, null));
    const ko = words("ko", coach.body);
    const en = words("en", coach.body);
    expect(ko).toContain(`${arr.callsign}${closedSyllable(arr.callsign) ? "을" : "를"} 누르세요`);
    expect(en).toContain(`Select ${arr.callsign}`);
    expect(en).not.toMatch(/[가-힣]/);
    expect(`${ko}${en}`).not.toMatch(/undefined|\{\w+\}/);
  });

  it("names the departure before it shows up", () => {
    const empty = coachStep({ aircraft: [], selectedId: null, runway: "09", welcomed: true });
    expect(empty.step).toBe("clear");
    const card = { k: "tut.done.body", p: {} } as const;
    expect(words("ko", card)).toMatch(/^출발기가 /);
    expect(words("en", card)).toMatch(/^The departure /);
  });
});
