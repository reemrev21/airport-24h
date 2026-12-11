/**
 * Automatic controller for observation mode (and the sandbox's hands-off
 * switch). It issues the same clearances a player would, through the same
 * command interface, so everything it does is something the player could
 * have done.
 *
 * One runway is shared by arrivals and departures, so most of the work is
 * timing. Each arrival gets an estimated time to touchdown, and
 *   - landing clearances go out so consecutive landers are LANDING_GAP apart,
 *     or DEPARTURE_WINDOW apart when a departure is waiting, which leaves
 *     room for it to line up and get airborne between them;
 *   - a departure is cleared only when every cleared arrival is at least
 *     DEPARTURE_CLEAR away and the runway is empty;
 *   - an arrival close in with the runway still occupied is sent around.
 * Emergencies are cleared first and never wait for a departure.
 */
import { APPROACH, RUNWAY } from "./airport";
import type { Aircraft, Simulation } from "./engine";
import { dist2d } from "./motion";
import type { CommandType, GateId, Phase } from "./types";

/** Sim seconds between decisions. */
const DECISION_INTERVAL = 1;
/** Seconds between consecutive touchdowns: one landing roll and a margin. */
const LANDING_GAP = 70;
/** Seconds between touchdowns that leave a departure room in between. */
const DEPARTURE_WINDOW = 125;
/** A departure needs the next touchdown at least this far away, s (line-up, roll, climb-out). */
const DEPARTURE_CLEAR = 76;
/** Allowance for estimates being off when fitting a landing behind a departure, s. */
const ETA_MARGIN = 30;
/** Below this distance an arrival goes around if the runway is still occupied, m. */
const GO_AROUND_AT = 1800;
/** Two arrivals this close (m horizontally, m vertically): the one behind is taken off the approach. */
const CONVERGE_H = 2200;
const CONVERGE_V = 250;
/** Touchdown to the gate, roughly, s. */
const TAXI_IN_TIME = 70;
/** Pushback until the gate is free, roughly, s. */
const PUSHBACK_TIME = 60;
/** Uncleared arrivals turn for the hold this far before the intermediate fix, m. */
const EARLY_HOLD = 2500;
/** Gap between consecutive departures, sim seconds after rotation. */
const DEPARTURE_SPACING = 45;
/** Aircraft allowed on the way to (or waiting at) the holding point. */
const DEPARTURE_QUEUE = 4;
/** Ground traffic this close to a gate's lane point keeps a pushback waiting, m. */
const PUSHBACK_CLEARANCE = 230;
/** Average ground speed from vectors to touchdown, m/s. */
const APPROACH_SPEED = 78;
/** Extra time to leave the holding orbit and turn in, s. */
const HOLD_EXIT = 35;

const GATE_TIME: ReadonlySet<Phase> = new Set(["FINAL", "LANDING", "TAXI_IN", "AWAITING_GATE"]);
const GROUND_MOVERS: ReadonlySet<Phase> = new Set(["TAXI_IN", "TAXI_OUT", "PUSHBACK", "AWAITING_TAXI", "LANDING"]);
const DEPARTING: ReadonlySet<Phase> = new Set(["LINE_UP", "TAKEOFF_ROLL"]);
const OUTBOUND: ReadonlySet<Phase> = new Set(["PUSHBACK", "AWAITING_TAXI", "TAXI_OUT", "HOLD_SHORT", "LINE_UP"]);

export class AutoController {
  private nextDecision = 0;

  constructor(private readonly sim: Simulation) {}

  update(): void {
    if (this.sim.time < this.nextDecision) return;
    this.nextDecision = this.sim.time + DECISION_INTERVAL;
    const all = this.sim.list().filter((a) => a.phase !== "CRASHED" && a.phase !== "DEPARTED");
    this.goArounds(all);
    this.spacing(all);
    this.departures(all);
    this.landings(all);
    this.gates(all);
    this.pushbacks(all);
    this.taxiOut(all);
  }

  private can(ac: Aircraft, type: CommandType): boolean {
    return this.sim.availableCommands(ac).includes(type);
  }

  private issue(ac: Aircraft, type: Exclude<CommandType, "ASSIGN_GATE">): boolean {
    return this.sim.command({ type, aircraftId: ac.id }).ok;
  }

  /** Along-runway position of touchdown and of the approach fixes, world x. */
  private wx(u: number): number {
    return this.sim.rw.dir * u;
  }

  /** Straight-line distance to the touchdown zone of the runway in use, m. */
  private toTouchdown(ac: Aircraft): number {
    return dist2d(ac.x, ac.y, this.wx(RUNWAY.touchdownX), 0);
  }

  /** Estimated seconds to touchdown, flying the approach from where it is now. */
  eta(ac: Aircraft): number {
    if (ac.phase === "LANDING") return 0;
    if (ac.phase === "FINAL") return this.toTouchdown(ac) / (APPROACH_SPEED - 5);
    // Vectored to join the centreline between the intermediate and final fixes.
    const u = this.sim.rw.dir * ac.x;
    const ju = Math.min(Math.max(u + 3000, APPROACH.ifX), APPROACH.fafX);
    const join = dist2d(ac.x, ac.y, this.wx(ju), 0);
    const along = RUNWAY.touchdownX - ju;
    const outbound = u > RUNWAY.thresholdX ? 2 * (u - RUNWAY.thresholdX) + 6000 : 0;
    return (join + along + outbound) / APPROACH_SPEED + (ac.phase === "HOLDING" ? HOLD_EXIT : 0);
  }

  /** Arrivals committed to the runway, as times to touchdown. */
  private landers(all: Aircraft[]): number[] {
    return all
      .filter((a) => a.phase === "FINAL" || a.phase === "LANDING" || (a.phase === "APPROACH" && a.clearedToLand))
      .map((a) => this.eta(a));
  }

  private goArounds(all: Aircraft[]): void {
    const occupants = this.sim.runwayOccupants();
    for (const ac of all) {
      if (ac.phase !== "FINAL" || this.toTouchdown(ac) > GO_AROUND_AT) continue;
      const blocked = occupants.some((o) => o !== ac) || all.some((o) => DEPARTING.has(o.phase));
      if (blocked && this.can(ac, "GO_AROUND")) this.issue(ac, "GO_AROUND");
    }
  }

  /**
   * Estimates are only estimates: if two arrivals close up on each other,
   * the one further from the runway leaves the approach for the hold.
   */
  private spacing(all: Aircraft[]): void {
    const flying = all.filter((a) => a.phase === "APPROACH" || a.phase === "FINAL");
    for (const a of flying) {
      for (const b of flying) {
        if (a === b || !b.clearedToLand && b.phase !== "FINAL") continue;
        if (dist2d(a.x, a.y, b.x, b.y) > CONVERGE_H || Math.abs(a.alt - b.alt) > CONVERGE_V) continue;
        if (this.eta(a) < this.eta(b)) continue; // a is ahead
        if (a.emergency && !b.emergency) continue;
        if (a.phase === "APPROACH" && this.can(a, "HOLD")) this.issue(a, "HOLD");
        else if (a.phase === "FINAL" && this.can(a, "GO_AROUND")) this.issue(a, "GO_AROUND");
        return;
      }
    }
  }

  /** Clearing this arrival now would have it turn in too close and go around unstable. */
  private tooCloseToTurnIn(ac: Aircraft): boolean {
    const u = this.sim.rw.dir * ac.x;
    const inbound = Math.cos(ac.heading - this.sim.rw.heading) > 0;
    return inbound && u > RUNWAY.thresholdX - 3500 && u <= RUNWAY.thresholdX + 500;
  }

  private landings(all: Aircraft[]): void {
    const waiting = all
      .filter((a) => (a.phase === "APPROACH" && !a.clearedToLand) || a.phase === "HOLDING")
      .map((a) => ({ ac: a, eta: this.eta(a) }))
      .sort((a, b) => {
        const ea = a.ac.emergency ? a.ac.emergency.deadline : Infinity;
        const eb = b.ac.emergency ? b.ac.emergency.deadline : Infinity;
        return ea !== eb ? ea - eb : a.eta - b.eta;
      });
    // In sequence order; an emergency is never overtaken, anyone else may be
    // overtaken by one that already holds a gate (cleared once, then sent
    // around by a closure) while it waits for somewhere to park.
    for (const w of waiting) {
      if (this.tooCloseToTurnIn(w.ac) || !this.can(w.ac, "CLEAR_TO_LAND")) continue;
      if (this.landingFits(all, w)) {
        this.issue(w.ac, "CLEAR_TO_LAND"); // one per decision, so the next sees it as a lander
        break;
      }
      if (w.ac.emergency || !this.timingFits(all, w)) break;
    }
    // Whoever is not going to be cleared in time turns for the hold early,
    // before it reaches the approach course the cleared traffic is flying.
    for (const w of waiting) {
      if (w.ac.phase !== "APPROACH" || w.ac.clearedToLand) continue;
      if (this.sim.rw.dir * w.ac.x >= APPROACH.ifX - EARLY_HOLD && this.can(w.ac, "HOLD")) this.issue(w.ac, "HOLD");
    }
  }

  private landingFits(all: Aircraft[], next: { ac: Aircraft; eta: number }): boolean {
    if (!this.timingFits(all, next)) return false;
    // An arrival with nowhere to park blocks the taxiway, so it waits up here.
    return next.ac.emergency !== null || next.ac.gate !== null || this.gateFreeBy(all, next.eta + TAXI_IN_TIME, next.ac);
  }

  /** Whether the runway has room for this arrival at its estimated time. */
  private timingFits(all: Aircraft[], next: { ac: Aircraft; eta: number }): boolean {
    const landers = this.landers(all);
    // A departure already rolling must be airborne and clear first.
    if (all.some((a) => DEPARTING.has(a.phase)) && next.eta < DEPARTURE_CLEAR - 20) return false;
    if (landers.some((l) => Math.abs(next.eta - l) < LANDING_GAP)) return false;
    // A departure at (or nearly at) the holding point gets the next slot:
    // a new arrival is fitted in only behind it, so departures never starve.
    const departureWaiting = all.some(
      (a) => a.phase === "HOLD_SHORT" || (a.phase === "LINE_UP" && !a.clearedTakeoff) || (a.phase === "TAXI_OUT" && a.route.length <= 2),
    );
    if (departureWaiting && !next.ac.emergency) {
      const last = landers.length > 0 ? Math.max(...landers) : -Infinity;
      const after = Math.max(DEPARTURE_CLEAR, last + DEPARTURE_WINDOW) + ETA_MARGIN;
      if (next.eta < after) return false;
    }
    return true;
  }

  /**
   * Whether a gate will be free for one more arrival by `time` seconds from
   * now, after the arrivals already on their way without a gate take theirs.
   */
  private gateFreeBy(all: Aircraft[], time: number, ac?: Aircraft): boolean {
    const freeIn: number[] = [];
    // A full taxiway keeps the ready ones at their gates a while longer.
    const queueWait = Math.max(0, all.filter((a) => OUTBOUND.has(a.phase)).length - DEPARTURE_QUEUE + 1) * 90;
    // The A380 only fits the code F stand, so only that one counts for it.
    const heavy = ac?.perf.code === "A380";
    for (const gate of this.standsFor(ac)) {
      if (this.sim.gateUsable(gate)) {
        freeIn.push(0);
        continue;
      }
      const owner = all.find((a) => a.id === this.sim.gateOwnerOf(gate));
      if (!owner) continue; // out of service
      if (owner.phase === "TURNAROUND") freeIn.push(owner.turnaroundTotal - owner.turnaroundElapsed + PUSHBACK_TIME);
      else if (owner.phase === "READY") freeIn.push(PUSHBACK_TIME + queueWait);
      else if (owner.phase === "PUSHBACK") freeIn.push(PUSHBACK_TIME / 2);
    }
    freeIn.sort((a, b) => a - b);
    const without = all.filter(
      (a) =>
        a.gate === null &&
        (!heavy || a.perf.code === "A380") &&
        (GATE_TIME.has(a.phase) || (a.phase === "APPROACH" && a.clearedToLand)),
    ).length;
    const slot = freeIn[without];
    return slot !== undefined && slot <= time;
  }

  private departures(all: Aircraft[]): void {
    const ready = all.find((a) => a.phase === "HOLD_SHORT" || (a.phase === "LINE_UP" && !a.clearedTakeoff));
    if (!ready || !this.can(ready, "CLEARED_FOR_TAKEOFF")) return;
    if (this.sim.runwayOccupants().some((o) => o !== ready)) return;
    if (all.some((a) => a !== ready && (DEPARTING.has(a.phase) || a.phase === "LANDING"))) return;
    const t = this.sim.time;
    if (all.some((a) => a.phase === "CLIMB" && a.flight.atd !== null && t - a.flight.atd < DEPARTURE_SPACING)) return;
    if (this.landers(all).some((eta) => eta < DEPARTURE_CLEAR)) return;
    // An emergency on its way in keeps the runway free, cleared or not.
    if (all.some((a) => a.emergency && !a.onGround && this.eta(a) < DEPARTURE_CLEAR * 1.5)) return;
    this.issue(ready, "CLEARED_FOR_TAKEOFF");
  }

  private gates(all: Aircraft[]): void {
    const needing = all
      .filter((a) => a.gate === null && (GATE_TIME.has(a.phase) || (a.phase === "APPROACH" && a.clearedToLand)))
      .sort((a, b) => order(a) - order(b));
    for (const ac of needing) {
      if (!this.can(ac, "ASSIGN_GATE")) continue;
      for (const gate of this.standsFor(ac)) {
        if (!this.sim.gateUsable(gate)) continue;
        if (this.sim.command({ type: "ASSIGN_GATE", aircraftId: ac.id, gate }).ok) break;
      }
    }
  }

  /**
   * Gates an aircraft may take, best first: the A380 only the code F stand;
   * everyone else the ordinary gates first, keeping the code F stand free.
   */
  private standsFor(ac?: Aircraft): GateId[] {
    const { gateIds, heavyGate } = this.sim.layout;
    if (ac?.perf.code === "A380") return heavyGate ? [heavyGate] : [];
    if (!heavyGate) return gateIds;
    return [...gateIds.filter((g) => g !== heavyGate), heavyGate];
  }

  private pushbacks(all: Aircraft[]): void {
    if (all.some((a) => a.phase === "PUSHBACK")) return;
    // Only as many as the taxiway to the holding point can take: anyone pushed
    // back is given taxi at once, so nobody is left parked on the apron lane.
    if (all.filter((a) => OUTBOUND.has(a.phase)).length >= DEPARTURE_QUEUE) return;
    const ready = all
      .filter((a) => a.phase === "READY" && a.gate !== null)
      .sort((a, b) => a.flight.std - b.flight.std);
    for (const ac of ready) {
      const lane = this.sim.layout.gates[ac.gate!].laneNode;
      const node = this.sim.graph.node(lane);
      const busy = all.some(
        (o) =>
          o !== ac &&
          GROUND_MOVERS.has(o.phase) &&
          (o.route.includes(lane) || dist2d(o.x, o.y, node.x, node.y) < PUSHBACK_CLEARANCE),
      );
      if (busy) continue;
      if (this.issue(ac, "PUSHBACK")) return;
    }
  }

  private taxiOut(all: Aircraft[]): void {
    for (const ac of all) {
      if ((ac.phase === "TAXI_IN" || ac.phase === "TAXI_OUT") && ac.holdPosition && this.can(ac, "RESUME_TAXI")) {
        this.issue(ac, "RESUME_TAXI");
      }
      if (ac.phase === "AWAITING_TAXI" && this.can(ac, "TAXI_TO_RUNWAY")) this.issue(ac, "TAXI_TO_RUNWAY");
    }
  }
}

/** Gate assignment order: whoever is closest to needing one. */
function order(a: Aircraft): number {
  switch (a.phase) {
    case "AWAITING_GATE":
      return 0;
    case "TAXI_IN":
      return 1;
    case "LANDING":
      return 2;
    case "FINAL":
      return 3;
    default:
      return 4;
  }
}
