/** Ground movement: following a taxi route and stopping behind traffic. */
import type { Aircraft } from "./aircraft";
import {
  GROUND_FOLLOW_CONE,
  GROUND_FOLLOW_DISTANCE,
  TAXI_ACCEL,
  TAXI_DECEL,
  TAXI_SPEED,
  TAXI_TURN_SPEED,
} from "./constants";
import { approach, dist2d, groundTurnToward, wrapAngle } from "./motion";
import { listAircraft, type SimState, taxiGraph } from "./state";
import type { Phase } from "./types";
import { taxiFactor } from "./weather";

const GROUND_MOVING: ReadonlySet<Phase> = new Set(["TAXI_IN", "TAXI_OUT", "LINE_UP"]);

/**
 * Follows the remaining taxi route. Returns true once the last node is reached.
 */
export function followRoute(state: SimState, ac: Aircraft, dt: number, maxSpeed = TAXI_SPEED): boolean {
  if (ac.route.length === 0) {
    ac.speed = 0;
    return true;
  }
  const next = taxiGraph(state).node(ac.route[0]!);
  const toNext = dist2d(ac.x, ac.y, next.x, next.y);

  let remaining = toNext;
  let prev = next;
  for (let i = 1; i < ac.route.length; i++) {
    const n = taxiGraph(state).node(ac.route[i]!);
    remaining += dist2d(prev.x, prev.y, n.x, n.y);
    prev = n;
  }

  let target = maxSpeed * taxiFactor(state.weather.kind, state.facilities.has("CAT3"));
  // Slow for corners.
  if (ac.route.length >= 2) {
    const after = taxiGraph(state).node(ac.route[1]!);
    const inbound = Math.atan2(next.y - ac.y, next.x - ac.x);
    const outbound = Math.atan2(after.y - next.y, after.x - next.x);
    if (Math.abs(wrapAngle(outbound - inbound)) > Math.PI / 6) {
      target = Math.min(target, Math.sqrt(TAXI_TURN_SPEED ** 2 + 2 * TAXI_DECEL * toNext));
    }
  }
  // Stop at the end of the route.
  target = Math.min(target, Math.max(1, Math.sqrt(2 * TAXI_DECEL * remaining)));
  if (ac.holdPosition || ac.trafficHold) target = 0;

  ac.speed =
    target > ac.speed ? approach(ac.speed, target, TAXI_ACCEL * dt) : approach(ac.speed, target, 2 * TAXI_DECEL * dt);

  let travel = ac.speed * dt;
  while (travel > 0 && ac.route.length > 0) {
    const n = taxiGraph(state).node(ac.route[0]!);
    const d = dist2d(ac.x, ac.y, n.x, n.y);
    if (d > 0.01) groundTurnToward(ac, Math.atan2(n.y - ac.y, n.x - ac.x), dt);
    if (travel >= d) {
      ac.x = n.x;
      ac.y = n.y;
      travel -= d;
      ac.route.shift();
    } else {
      ac.x += ((n.x - ac.x) / d) * travel;
      ac.y += ((n.y - ac.y) / d) * travel;
      travel = 0;
    }
  }
  if (ac.route.length === 0) {
    ac.speed = 0;
    return true;
  }
  return false;
}

/** Direction an aircraft on the ground is moving (or about to move). */
function travelDirection(state: SimState, ac: Aircraft): number {
  if (ac.phase === "PUSHBACK") return ac.heading + Math.PI;
  if (ac.route.length > 0) {
    const n = taxiGraph(state).node(ac.route[0]!);
    if (dist2d(ac.x, ac.y, n.x, n.y) > 1) return Math.atan2(n.y - ac.y, n.x - ac.x);
  }
  return ac.heading;
}

/** Taxiing aircraft stop behind traffic ahead. Mutual blocks resolve by id. */
export function updateTrafficHolds(state: SimState): void {
  const ground = listAircraft(state).filter((a) => a.onGround && a.phase !== "CRASHED");
  const movers = ground.filter((a) => GROUND_MOVING.has(a.phase) && a.route.length > 0);
  const blockedBy = new Map<string, Set<string>>();
  for (const a of movers) {
    const dir = travelDirection(state, a);
    const set = new Set<string>();
    for (const b of ground) {
      if (a === b) continue;
      const d = dist2d(a.x, a.y, b.x, b.y);
      if (d > GROUND_FOLLOW_DISTANCE + (a.perf.length + b.perf.length) / 2) continue;
      const bearing = Math.atan2(b.y - a.y, b.x - a.x);
      if (Math.abs(wrapAngle(bearing - dir)) <= GROUND_FOLLOW_CONE) set.add(b.id);
    }
    blockedBy.set(a.id, set);
  }
  for (const a of movers) {
    const set = blockedBy.get(a.id)!;
    let held = false;
    for (const otherId of set) {
      const mutual = blockedBy.get(otherId)?.has(a.id);
      if (!mutual || a.id > otherId) {
        held = true;
        break;
      }
    }
    a.trafficHold = held;
  }
  for (const a of ground) if (!GROUND_MOVING.has(a.phase)) a.trafficHold = false;
}
