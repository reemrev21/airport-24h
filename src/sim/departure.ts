/** Departures: pushback, taxi to the holding point, line-up, takeoff roll and climb-out. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { DEPARTURE_HANDOFF_RADIUS, RUNWAY } from "./airport";
import { PUSHBACK_SPEED } from "./constants";
import { releaseGate } from "./gates";
import {
  advance,
  approach,
  dist2d,
  groundTurnToward,
  speedTo,
  steerTo,
  turnToward,
  wrapAngle,
} from "./motion";
import { incident } from "./scoring";
import { log, runwayOccupants, runwayOps, type SimState, taxiGraph } from "./state";
import { followRoute } from "./taxi";
import { takeoffFactor } from "./weather";

export function updatePushback(state: SimState, ac: Aircraft, dt: number): void {
  const lane = taxiGraph(state).node(state.layout.gates[ac.gate!].laneNode);
  const d = dist2d(ac.x, ac.y, lane.x, lane.y);
  if (d > 0.5) {
    ac.speed = Math.min(PUSHBACK_SPEED, Math.max(0.5, d * 0.3));
    const step = Math.min(d, ac.speed * dt);
    ac.x += ((lane.x - ac.x) / d) * step;
    ac.y += ((lane.y - ac.y) / d) * step;
    return;
  }
  ac.x = lane.x;
  ac.y = lane.y;
  ac.speed = 0;
  // Nose toward the runway in use along the one-way lane.
  const facing = wrapAngle(runwayOps(state).heading + Math.PI);
  turnToward(ac, facing, dt, (25 * Math.PI) / 180);
  if (Math.abs(wrapAngle(ac.heading - facing)) < 0.01) {
    ac.heading = facing;
    ac.phase = "AWAITING_TAXI";
    releaseGate(state, ac);
    log(state, "info", tx("sim.pushedBack", { cs: ac.callsign }), [ac.id]);
  }
}

export function updateTaxiOut(state: SimState, ac: Aircraft, dt: number): void {
  if (followRoute(state, ac, dt)) {
    ac.phase = "HOLD_SHORT";
    log(state, "info", tx("sim.holdingShort", { cs: ac.callsign, rwy: state.runway }), [ac.id]);
  }
}

export function updateLineUp(state: SimState, ac: Aircraft, dt: number): void {
  if (ac.route.length > 0) {
    followRoute(state, ac, dt, 8);
    return;
  }
  ac.speed = 0;
  groundTurnToward(ac, runwayOps(state).heading, dt);
  if (ac.clearedTakeoff && Math.abs(wrapAngle(ac.heading - runwayOps(state).heading)) < 0.05) {
    ac.heading = runwayOps(state).heading;
    ac.phase = "TAKEOFF_ROLL";
    const others = runwayOccupants(state).filter((o) => o !== ac);
    if (others.length > 0) {
      incident(state, "RUNWAY_INCURSION", tx("sim.incursionTakeoff", { cs: ac.callsign }), [ac, ...others]);
    }
  }
}

export function updateTakeoffRoll(state: SimState, ac: Aircraft, dt: number): void {
  ac.speed += ac.perf.takeoffAccel * takeoffFactor(state.weather.kind) * dt;
  ac.x += runwayOps(state).dir * ac.speed * dt;
  ac.y = approach(ac.y, 0, 2 * dt);
  if (ac.speed >= ac.perf.vRotate) {
    ac.phase = "CLIMB";
    ac.onGround = false;
    ac.climbDir = runwayOps(state).dir;
    ac.departureFix.x = runwayOps(state).dir * (RUNWAY.endX + 12000);
    ac.flight.atd = state.time;
    state.stats.departures++;
    log(state, "info", tx("sim.tookOff", { cs: ac.callsign, dest: ac.flight.destination }), [ac.id]);
  }
}

export function updateClimb(state: SimState, ac: Aircraft, dt: number): void {
  if (ac.climbDir * ac.x > RUNWAY.endX + 1500) steerTo(ac, ac.departureFix.x, ac.departureFix.y, dt);
  speedTo(ac, ac.perf.vClimb, dt, 2);
  ac.verticalSpeed = approach(ac.verticalSpeed, ac.perf.climbRate, 4 * dt);
  ac.alt += ac.verticalSpeed * dt;
  ac.pitch = approach(ac.pitch, 0.22, 0.2 * dt);
  advance(ac, dt);
  if (Math.hypot(ac.x, ac.y) > DEPARTURE_HANDOFF_RADIUS) {
    ac.phase = "DEPARTED";
    log(state, "info", tx("sim.handoff", { cs: ac.callsign }), [ac.id]);
  }
}
