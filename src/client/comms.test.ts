import { describe, expect, it } from "vitest";
import type { EventLevel, SimEvent } from "@/sim/types";
import { calloutsFor, fromTower, logLines } from "./comms";

function ev(id: number, level: EventLevel, k = "sim.entered"): SimEvent {
  return { id, time: id * 10, level, message: { k: k as never, p: { cs: "KST1" } }, aircraftIds: [] };
}

describe("radio log", () => {
  it("tells tower transmissions from reports", () => {
    expect(fromTower(ev(1, "info", "sim.atc.clearedToLand"))).toBe(true);
    expect(fromTower(ev(2, "info", "sim.entered"))).toBe(false);
    expect(fromTower({ ...ev(3, "info"), message: "plain text" })).toBe(false);
  });

  it("filters the full log to warnings and alerts, keeping the newest", () => {
    const events = [ev(1, "info"), ev(2, "warn"), ev(3, "alert"), ev(4, "info"), ev(5, "warn")];
    expect(logLines(events, false, 3).map((e) => e.id)).toEqual([3, 4, 5]);
    expect(logLines(events, true, 10).map((e) => e.id)).toEqual([2, 3, 5]);
    expect(logLines(events, true, 2).map((e) => e.id)).toEqual([3, 5]);
  });
});

describe("callouts", () => {
  const events = [ev(1, "alert"), ev(2, "info"), ev(3, "alert"), ev(4, "warn"), ev(5, "alert"), ev(6, "alert")];

  it("shows only alerts, newest first, up to the limit", () => {
    expect(calloutsFor(events, 0, new Set(), 2).map((e) => e.id)).toEqual([6, 5]);
  });

  it("skips what was already in the log on mount", () => {
    expect(calloutsFor(events, 5, new Set(), 2).map((e) => e.id)).toEqual([6]);
  });

  it("does not bring back an older alert when a newer one is dismissed", () => {
    expect(calloutsFor(events, 0, new Set([6]), 2).map((e) => e.id)).toEqual([5]);
    expect(calloutsFor(events, 0, new Set([5, 6]), 2)).toEqual([]);
  });

  it("makes room for a new alert after the old ones went", () => {
    const more = [...events, ev(7, "alert")];
    expect(calloutsFor(more, 0, new Set([5, 6]), 2).map((e) => e.id)).toEqual([7]);
  });
});
