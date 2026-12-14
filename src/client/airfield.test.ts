import { describe, expect, it } from "vitest";
import { RUNWAY } from "@/sim/airport";
import {
  distanceMarkers,
  GLIDE_PATH_DEG,
  papiElevation,
  papiUnits,
  papiWhite,
  PAPI_HEIGHT,
  SIGNS,
  windsockPose,
} from "./airfield";

describe("distance-remaining markers", () => {
  const markers = distanceMarkers();

  it("stand every 1000 ft and count down in each direction", () => {
    expect(markers).toHaveLength(7);
    for (let i = 1; i < markers.length; i++) expect(markers[i]!.x - markers[i - 1]!.x).toBeCloseTo(304.8);
    // The west-facing side (read by eastbound 09 traffic) counts down to the east end.
    expect(markers.map((m) => m.front[0]!.text)).toEqual(["7", "6", "5", "4", "3", "2", "1"]);
    expect(markers.map((m) => m.back[0]!.text)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });

  it("show the thousands of feet left, rounded down", () => {
    for (const m of markers) {
      const east = (RUNWAY.endX - m.x) / 304.8;
      const west = (m.x - RUNWAY.thresholdX) / 304.8;
      expect(Number(m.front[0]!.text)).toBe(Math.floor(east));
      expect(Number(m.back[0]!.text)).toBe(Math.floor(west));
    }
  });
});

describe("signs", () => {
  it("stand clear of the runway and taxiway pavement", () => {
    for (const s of SIGNS) {
      expect(Math.abs(s.y)).toBeGreaterThan(RUNWAY.width / 2 + 10);
      // Taxiways down to the holding points run along x = ±1250, 23 m wide.
      if (s.y > 60) expect(Math.abs(Math.abs(s.x) - 1250)).toBeGreaterThan(11.5 + 5);
    }
  });

  it("put the runway on the mandatory sign at each holding point", () => {
    const mandatory = SIGNS.flatMap((s) => s.front.filter((p) => p.kind === "mandatory").map((p) => p.text));
    expect(mandatory.sort()).toEqual(["09-27", "09-27", "27-09", "27-09"]);
  });
});

describe("PAPI", () => {
  it("shows two white and two red on the glide path", () => {
    expect(papiWhite(GLIDE_PATH_DEG)).toEqual([true, true, false, false]);
    expect(papiWhite(2)).toEqual([false, false, false, false]);
    expect(papiWhite(4)).toEqual([true, true, true, true]);
    expect(papiWhite(2.7).filter(Boolean)).toHaveLength(1);
  });

  it("stands left of the landing direction, abeam the touchdown point", () => {
    const u09 = papiUnits("09");
    const u27 = papiUnits("27");
    expect(u09.every((u) => u.x === RUNWAY.touchdownX && u.y > 0)).toBe(true);
    expect(u27.every((u) => u.x === -RUNWAY.touchdownX && u.y < 0)).toBe(true);
    // Outer unit first: farthest from the runway.
    expect(Math.abs(u09[0]!.y)).toBeGreaterThan(Math.abs(u09[3]!.y));
  });

  it("reads the glide path from final and nothing from behind", () => {
    const unit = papiUnits("09")[1]!;
    const d = 3000;
    const onPath = PAPI_HEIGHT + d * Math.tan((3 * Math.PI) / 180);
    expect(papiElevation(unit, unit.x - d, unit.y, onPath)).toBeCloseTo(3, 1);
    expect(papiElevation(unit, unit.x + d, unit.y, onPath)).toBeNull();
  });
});

describe("windsock", () => {
  it("points downwind", () => {
    // Wind from the north blows south: sim −y is three.js +z, i.e. rotation.y = −90°.
    const north = windsockPose(0, 20);
    expect(Math.cos(north.heading)).toBeCloseTo(0);
    expect(-Math.sin(north.heading)).toBeCloseTo(1);
    // Wind from the east blows west: three.js −x.
    const east = windsockPose(90, 20);
    expect(Math.cos(east.heading)).toBeCloseTo(-1);
  });

  it("hangs in calm and flies straight out in a strong wind", () => {
    expect(windsockPose(90, 0).droop).toBeCloseTo((75 * Math.PI) / 180);
    expect(windsockPose(90, 15).droop).toBe(0);
    expect(windsockPose(90, 30).droop).toBe(0);
    const mid = windsockPose(90, 7.5).droop;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan((75 * Math.PI) / 180);
  });
});
