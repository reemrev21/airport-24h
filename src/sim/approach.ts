/** Arrivals in the air before final: vectors to the centreline, the holding stack, missed approaches. */
import { type Text, tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { APPROACH, RUNWAY } from "./airport";
import { DESCENT_RATE } from "./constants";
import { advance, altitudeTo, approach, clamp, dist2d, speedTo, steerTo } from "./motion";
import { alongRunway, listAircraft, log, runwayOps, type SimState, worldX } from "./state";

export function updateApproach(state: SimState, ac: Aircraft, dt: number): void {
  // Vector toward a lead point on the extended centreline: intercepts the localizer.
  const u = alongRunway(state, ac.x);
  // On the far side after the runway was turned around: downwind south of the field, then in.
  const outbound = Math.cos(ac.heading - runwayOps(state).heading) < 0;
  const downwind = u > RUNWAY.thresholdX || (outbound && u > APPROACH.fafX - 1500);
  if (downwind) {
    steerTo(ac, worldX(state, APPROACH.fafX - 2500), APPROACH.hold.y, dt);
  } else {
    const tu = clamp(u + 3000, APPROACH.ifX, APPROACH.fafX);
    steerTo(ac, worldX(state, tu), 0, dt);
  }
  speedTo(ac, ac.perf.vApproach + (u < APPROACH.ifX - 3000 ? 15 : 0), dt);
  // Stay at holding level until clear of the holding area.
  const nearHold =
    ac.holdAlt !== null &&
    dist2d(ac.x, ac.y, worldX(state, APPROACH.hold.x), APPROACH.hold.y) < APPROACH.hold.radius + 1200;
  if (!nearHold) ac.holdAlt = null;
  altitudeTo(ac, ac.holdAlt ?? APPROACH.ifAlt, dt, DESCENT_RATE);
  advance(ac, dt);
  ac.pitch = 0;

  const aligned = Math.cos(ac.heading - runwayOps(state).heading) > 0.3;
  const inCorridor = u >= APPROACH.ifX - 1500 && u <= RUNWAY.thresholdX - 2500 && Math.abs(ac.y) < 2500;
  if (ac.clearedToLand && aligned && inCorridor) {
    const d0 = RUNWAY.touchdownX - u;
    ac.final = { d0, e0: ac.y, a0: ac.alt };
    ac.phase = "FINAL";
    ac.finalRiskChecked = false;
    ac.holdAlt = null;
    return;
  }
  if (ac.clearedToLand && !downwind && u > RUNWAY.thresholdX - 2500) {
    goAround(state, ac, tx("sim.reason.unstable"));
    return;
  }
  if (!ac.clearedToLand && u >= APPROACH.ifX - 800 && Math.abs(ac.y) < 3000) {
    enterHold(state, ac);
    log(state, "warn", tx("sim.holdNoClearance", { cs: ac.callsign }), [ac.id]);
  }
}

export function enterHold(state: SimState, ac: Aircraft): void {
  // Levels still held by anyone in the holding area, including aircraft just
  // cleared out of it that keep their level until clear of the others.
  const used = new Set(
    listAircraft(state)
      .filter((o) => o !== ac && o.holdAlt !== null && (o.phase === "HOLDING" || o.phase === "APPROACH"))
      .map((o) => o.holdAlt),
  );
  let level = APPROACH.holdBaseAlt;
  while (used.has(level)) level += APPROACH.holdStep;
  ac.holdAlt = level;
  ac.phase = "HOLDING";
  ac.clearedToLand = false;
}

export function updateHolding(state: SimState, ac: Aircraft, dt: number): void {
  const { y: cy, radius } = APPROACH.hold;
  const cx = worldX(state, APPROACH.hold.x);
  const phi = Math.atan2(ac.y - cy, ac.x - cx);
  const lead = phi + 0.4; // counter-clockwise pursuit
  steerTo(ac, cx + Math.cos(lead) * radius, cy + Math.sin(lead) * radius, dt);
  speedTo(ac, ac.perf.vApproach, dt);
  altitudeTo(ac, ac.holdAlt ?? APPROACH.holdBaseAlt, dt, DESCENT_RATE);
  advance(ac, dt);
  ac.pitch = 0;
}

export function goAround(state: SimState, ac: Aircraft, reason: Text): void {
  ac.phase = "GO_AROUND";
  ac.clearedToLand = false;
  ac.final = null;
  ac.shortFinalWarned = false;
  ac.finalRiskChecked = false;
  ac.waypoints = APPROACH.missed.map((w) => ({ x: worldX(state, w.x), y: w.y, alt: w.alt }));
  log(state, "warn", tx("sim.goAround", { cs: ac.callsign, reason }), [ac.id]);
}

export function updateGoAround(state: SimState, ac: Aircraft, dt: number): void {
  const wp = ac.waypoints[0];
  if (!wp) {
    enterHold(state, ac);
    return;
  }
  steerTo(ac, wp.x, wp.y, dt);
  speedTo(ac, ac.perf.vApproach + 10, dt);
  altitudeTo(ac, wp.alt, dt, ac.perf.climbRate);
  ac.pitch = approach(ac.pitch, ac.verticalSpeed > 2 ? 0.15 : 0, 0.3 * dt);
  advance(ac, dt);
  if (dist2d(ac.x, ac.y, wp.x, wp.y) < 900) ac.waypoints.shift();
}
