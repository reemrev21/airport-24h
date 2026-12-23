/** Final approach, touchdown and the landing roll, until the aircraft leaves the runway. */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import { RUNWAY, type RunwayExit } from "./airport";
import { goAround } from "./approach";
import { simClock } from "./clock";
import { ARFF_INSPECTION, GLIDE_SLOPE, SCORE, SHORT_FINAL } from "./constants";
import { approach, speedTo } from "./motion";
import { closeRunway } from "./runway";
import { incident, recordMovement } from "./scoring";
import { alongRunway, log, runwayOccupants, runwayOps, type SimState, taxiGraph, waitNode } from "./state";
import { brakingFactor, finalRisk } from "./weather";

export function updateFinal(state: SimState, ac: Aircraft, dt: number): void {
  const f = ac.final!;
  speedTo(ac, ac.perf.vRef, dt, 0.8);
  const prevX = ac.x;
  const prevY = ac.y;
  const prevAlt = ac.alt;
  ac.x += runwayOps(state).dir * ac.speed * dt;
  const d = Math.max(0, RUNWAY.touchdownX - alongRunway(state, ac.x));
  const k = f.d0 > 0 ? (d / f.d0) ** 2 : 0;
  ac.y = f.e0 * k;
  const glide = d * Math.tan(GLIDE_SLOPE);
  const glide0 = f.d0 * Math.tan(GLIDE_SLOPE);
  ac.alt = Math.max(0, glide + (f.a0 - glide0) * k);
  ac.heading = Math.atan2(ac.y - prevY, ac.x - prevX);
  ac.verticalSpeed = (ac.alt - prevAlt) / dt;
  ac.pitch = 0.05;

  const others = runwayOccupants(state).filter((o) => o !== ac);
  if (!ac.shortFinalWarned && d < SHORT_FINAL && others.length > 0) {
    ac.shortFinalWarned = true;
    log(state, "alert", tx("sim.shortFinalOccupied", { cs: ac.callsign }), [
      ac.id,
      ...others.map((o) => o.id),
    ]);
  }

  const risk = finalRisk(state.weather, state.facilities.has("CAT3"));
  if (risk && !ac.finalRiskChecked && ac.alt < risk.height) {
    ac.finalRiskChecked = true;
    // An emergency lands whatever the weather.
    if (!ac.emergency && state.eventRng.next() < risk.chance) {
      goAround(state, ac, risk.reason);
      return;
    }
  }

  if (alongRunway(state, ac.x) >= RUNWAY.touchdownX) touchdown(state, ac, others);
}

function touchdown(state: SimState, ac: Aircraft, runwayOthers: Aircraft[]): void {
  ac.phase = "LANDING";
  ac.onGround = true;
  ac.alt = 0;
  ac.y = 0;
  ac.heading = runwayOps(state).heading;
  ac.pitch = 0;
  ac.verticalSpeed = 0;
  ac.final = null;
  ac.flight.ata = state.time;
  state.stats.arrivals++;
  if (runwayOthers.length > 0) {
    incident(state, "RUNWAY_INCURSION", tx("sim.incursionLanding", { cs: ac.callsign }), [
      ac,
      ...runwayOthers,
    ]);
  }
  const delay = recordMovement(state, ac.flight.sta, state.time);
  log(state, "info", tx("sim.landed", { cs: ac.callsign, delay }), [ac.id]);
  ac.exitNode = null;
  if (ac.emergency) {
    if (!ac.emergency.overdue) {
      state.stats.score += SCORE.emergencyLanded;
      state.stats.emergencyLandings++;
      log(state, "info", tx("sim.emergencyLanded", { cs: ac.callsign, pts: SCORE.emergencyLanded }), [ac.id]);
    }
    // An engine failure stops on the runway for the fire crews (updateLanding).
    if (ac.emergency.kind === "ENGINE") return;
    ac.emergency = null;
  }
  chooseExit(state, ac);
}

function landingDecel(state: SimState, ac: Aircraft): number {
  return ac.perf.landingDecel * brakingFactor(state.weather.kind, state.runwaySnow);
}

/** Exit speed: high-speed exits let traffic leave the runway sooner. */
function exitSpeedOf(state: SimState, exit: RunwayExit): number {
  return state.facilities.has("RAPID_EXITS") && exit.maxSpeed >= 15 ? exit.maxSpeed * 1.45 : exit.maxSpeed;
}

/** First exit ahead the aircraft can make at its current speed (else the last one). */
function chooseExit(state: SimState, ac: Aircraft): void {
  const exits = runwayOps(state).exits;
  const decel = landingDecel(state, ac);
  let pick = exits[exits.length - 1]!;
  for (const exit of exits) {
    const ahead = alongRunway(state, taxiGraph(state).node(exit.runwayNode).x) - alongRunway(state, ac.x);
    if (ahead <= 1) continue;
    const stopDist = (ac.speed ** 2 - exitSpeedOf(state, exit) ** 2) / (2 * decel);
    if (ahead >= stopDist + 50) {
      pick = exit;
      break;
    }
  }
  ac.exitNode = pick.runwayNode;
  ac.exitSpeed = exitSpeedOf(state, pick);
}

export function updateLanding(state: SimState, ac: Aircraft, dt: number): void {
  const dir = runwayOps(state).dir;
  if (!ac.exitNode) {
    // Engine failure: brake to a stop on the runway and wait for the fire crews.
    ac.speed = approach(ac.speed, 0, landingDecel(state, ac) * dt);
    ac.x += dir * ac.speed * dt;
    if (ac.speed > 0) return;
    const e = ac.emergency;
    if (e && e.kind === "ENGINE" && e.inspectUntil === null) {
      e.inspectUntil = state.time + ARFF_INSPECTION;
      log(
        state,
        "warn",
        tx("sim.arffInspecting", { cs: ac.callsign, until: simClock(e.inspectUntil) }),
        [ac.id],
      );
    }
    if (e && e.inspectUntil !== null && state.time < e.inspectUntil) return;
    if (e) {
      ac.emergency = null;
      log(state, "info", tx("sim.arffDone", { cs: ac.callsign }), [ac.id]);
    }
    chooseExit(state, ac);
    return;
  }
  const node = taxiGraph(state).node(ac.exitNode);
  const remaining = alongRunway(state, node.x) - alongRunway(state, ac.x);
  const decel = landingDecel(state, ac);
  const vMax = Math.sqrt(ac.exitSpeed ** 2 + 2 * decel * Math.max(0, remaining));
  ac.speed = Math.min(vMax, approach(ac.speed, ac.exitSpeed * 0.9, decel * dt));
  ac.speed = Math.max(ac.speed, 3);
  ac.x += dir * ac.speed * dt;
  if (alongRunway(state, ac.x) >= alongRunway(state, node.x)) {
    ac.x = node.x;
    const goal = ac.gate ? state.layout.gates[ac.gate].node : waitNode(state);
    const path = taxiGraph(state).findPath(ac.exitNode, goal)!;
    ac.route = path.slice(1);
    ac.phase = "TAXI_IN";
    ac.exitNode = null;
    if (ac.birdStrike === "RUNWAY") {
      ac.birdStrike = "GATE";
      closeRunway(state, "BIRD_STRIKE", tx("sim.reason.birdDebris"), state.time + state.eventRng.range(60, 90));
    }
  }
}
