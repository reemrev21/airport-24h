/**
 * Simulation engine: a deterministic fixed-step model of the airport.
 *
 * Every aircraft runs through a finite state machine (see `Phase`).
 * Transitions happen either automatically (reaching a fix, finishing a
 * turnaround) or on a controller command. The engine never prevents unsafe
 * clearances — it detects their consequences (incursions, separation losses,
 * collisions) and scores them.
 *
 * This file is the way in: `Simulation` owns the state (state.ts) and `step`
 * is one tick, in order. What each step does lives in the module it is
 * imported from. Order matters: later steps see what earlier ones changed, and
 * both random streams are drawn from as the tick goes along.
 */
import { tx } from "@/i18n/text";
import type { Aircraft } from "./aircraft";
import type { AirportLayout, RunwayOps } from "./airport";
import { updateApproach, updateGoAround, updateHolding } from "./approach";
import { AutoController } from "./autopilot";
import { availableCommands, executeCommand } from "./commands";
import { detectConflicts } from "./conflicts";
import { SIM_STEP } from "./constants";
import { updateClimb, updateLineUp, updatePushback, updateTakeoffRoll, updateTaxiOut } from "./departure";
import { rollRandomEvent, runScript, setWeather, triggerable, triggerEvent, updateWeather } from "./events";
import { gateUsable, releaseGate, restoreGates, updateTaxiIn, updateTurnaround } from "./gates";
import type { TaxiGraph } from "./graph";
import { updateFinal, updateLanding } from "./landing";
import { reopenRunway, updateRunwayDirection, updateSnow } from "./runway";
import { checkEmergencyDeadlines } from "./scoring";
import { dueMovements, isEnded, judge } from "./session";
import { takeSnapshot } from "./snapshot";
import { spawnDue } from "./spawn";
import {
  createState,
  listAircraft,
  log,
  runwayOccupants,
  runwayOps,
  type SimState,
  type SimulationOptions,
  taxiGraph,
  waitNode,
} from "./state";
import { updateTrafficHolds } from "./taxi";
import type {
  Command,
  CommandResult,
  CommandType,
  FacilityId,
  GateId,
  RandomEventKind,
  RunwayClosure,
  RunwayId,
  SimSnapshot,
  Stats,
  Weather,
  WeatherKind,
} from "./types";
import { weatherName } from "./weather";

export type { Aircraft } from "./aircraft";
export type { SimulationOptions } from "./state";
export type { CommandResult, RandomEventKind } from "./types";

export class Simulation {
  private readonly state: SimState;
  private autopilot: AutoController | null = null;
  /** Scaled time not yet turned into whole steps, sim seconds. */
  private accumulator = 0;

  constructor(options: SimulationOptions = {}) {
    this.state = createState(options);
    if (options.autopilot) this.autopilot = new AutoController(this);
    spawnDue(this.state);
    log(this.state, "info", tx("sim.opening", { weather: weatherName(this.state.weather.kind) }), []);
  }

  // ── Running ───────────────────────────────────────────────────────────────

  /** Advances by real elapsed seconds, scaled by timeScale, in fixed steps. */
  advance(realSeconds: number): void {
    if (this.paused || this.ended) return;
    this.accumulator += Math.min(realSeconds, 0.25) * this.timeScale;
    let steps = 0;
    while (this.accumulator >= SIM_STEP && steps < 400) {
      this.step(SIM_STEP);
      this.accumulator -= SIM_STEP;
      steps++;
    }
  }

  /** Runs the simulation for `seconds` of sim time regardless of pause/scale. */
  run(seconds: number): void {
    const n = Math.round(seconds / SIM_STEP);
    for (let i = 0; i < n; i++) this.step(SIM_STEP);
  }

  /** One tick. */
  step(dt: number): void {
    const { state } = this;
    if (isEnded(state)) return;
    state.time += dt;
    updateEnvironment(state, dt);
    spawnDue(state);
    this.autopilot?.update();
    for (const ac of state.aircraft.values()) updateAircraft(state, ac, dt);
    updateTrafficHolds(state);
    detectConflicts(state);
    judge(state);
    removeFinished(state);
  }

  // ── Control ───────────────────────────────────────────────────────────────

  command(cmd: Command): CommandResult {
    return executeCommand(this.state, cmd);
  }

  availableCommands(ac: Aircraft): CommandType[] {
    return availableCommands(this.state, ac);
  }

  get autopilotOn(): boolean {
    return this.autopilot !== null;
  }

  /** Hands the clearances to the automatic controller, or back to the player. */
  setAutopilot(on: boolean): void {
    if (on === this.autopilotOn) return;
    this.autopilot = on ? new AutoController(this) : null;
    log(this.state, "info", tx(on ? "sim.autopilotOn" : "sim.autopilotOff"), []);
  }

  /** Forces a weather condition now (tests, scenarios). */
  setWeather(kind: WeatherKind): void {
    setWeather(this.state, kind);
  }

  /** Fires one operational event now. Returns false when nothing qualifies. */
  triggerEvent(kind: RandomEventKind): boolean {
    return triggerEvent(this.state, kind);
  }

  // ── Reading the state ─────────────────────────────────────────────────────

  snapshot(sinceEventId = 0): SimSnapshot {
    return takeSnapshot(this.state, this.autopilotOn, sinceEventId);
  }

  get(id: string): Aircraft | undefined {
    return this.state.aircraft.get(id);
  }

  list(): Aircraft[] {
    return listAircraft(this.state);
  }

  /** Aircraft currently occupying the runway (incl. departures before the far end). */
  runwayOccupants(): Aircraft[] {
    return runwayOccupants(this.state);
  }

  /** The events triggerEvent would fire right now (the sandbox greys out the rest). */
  triggerable(): RandomEventKind[] {
    return triggerable(this.state);
  }

  /** Landings and departures the schedule had due by now (see session.ts). */
  dueMovements(): number {
    return dueMovements(this.state);
  }

  /** The session is over (a scenario's verdict, an endless run's end). */
  get ended(): boolean {
    return isEnded(this.state);
  }

  /** Gate exists in service (not broken) and nobody holds it. */
  gateUsable(gate: GateId): boolean {
    return gateUsable(this.state, gate);
  }

  gateOwnerOf(gate: GateId): string | null {
    return this.state.gateOwner.get(gate) ?? null;
  }

  /** Gates and taxi graphs of this airport. */
  get layout(): AirportLayout {
    return this.state.layout;
  }

  get facilities(): ReadonlySet<FacilityId> {
    return this.state.facilities;
  }

  get stats(): Stats {
    return this.state.stats;
  }

  /** Taxi graph for the runway in use. */
  get graph(): TaxiGraph {
    return taxiGraph(this.state);
  }

  /** Operations data of the runway in use. */
  get rw(): RunwayOps {
    return runwayOps(this.state);
  }

  /** Where an arrival without a gate waits, for the runway in use. */
  get waitNode(): string {
    return waitNode(this.state);
  }

  // Readable and writable from outside, as plain fields would be.

  get time(): number {
    return this.state.time;
  }
  set time(value: number) {
    this.state.time = value;
  }

  get timeScale(): number {
    return this.state.timeScale;
  }
  set timeScale(value: number) {
    this.state.timeScale = value;
  }

  get paused(): boolean {
    return this.state.paused;
  }
  set paused(value: boolean) {
    this.state.paused = value;
  }

  get runway(): RunwayId {
    return this.state.runway;
  }
  set runway(value: RunwayId) {
    this.state.runway = value;
  }

  /** Announced change of direction, waiting for the field to clear. */
  get runwayChange(): { to: RunwayId; since: number } | null {
    return this.state.runwayChange;
  }
  set runwayChange(value: { to: RunwayId; since: number } | null) {
    this.state.runwayChange = value;
  }

  get runwayClosure(): RunwayClosure | null {
    return this.state.runwayClosure;
  }
  set runwayClosure(value: RunwayClosure | null) {
    this.state.runwayClosure = value;
  }

  /** Snow cover on the runway, 0..1. */
  get runwaySnow(): number {
    return this.state.runwaySnow;
  }
  set runwaySnow(value: number) {
    this.state.runwaySnow = value;
  }

  get weather(): Weather {
    return this.state.weather;
  }
  set weather(value: Weather) {
    this.state.weather = value;
  }
}

/** Everything that happens to the airport itself, before any aircraft moves. */
function updateEnvironment(state: SimState, dt: number): void {
  updateWeather(state);
  runScript(state);
  updateSnow(state, dt);
  reopenRunway(state);
  restoreGates(state);
  checkEmergencyDeadlines(state);
  updateRunwayDirection(state);
  rollRandomEvent(state);
}

/** Moves one aircraft on, according to the phase it is in. */
function updateAircraft(state: SimState, ac: Aircraft, dt: number): void {
  switch (ac.phase) {
    // Arrival
    case "APPROACH":
      return updateApproach(state, ac, dt);
    case "HOLDING":
      return updateHolding(state, ac, dt);
    case "FINAL":
      return updateFinal(state, ac, dt);
    case "GO_AROUND":
      return updateGoAround(state, ac, dt);
    case "LANDING":
      return updateLanding(state, ac, dt);
    case "TAXI_IN":
      return updateTaxiIn(state, ac, dt);
    case "TURNAROUND":
      return updateTurnaround(state, ac, dt);

    // Departure
    case "PUSHBACK":
      return updatePushback(state, ac, dt);
    case "TAXI_OUT":
      return updateTaxiOut(state, ac, dt);
    case "LINE_UP":
      return updateLineUp(state, ac, dt);
    case "TAKEOFF_ROLL":
      return updateTakeoffRoll(state, ac, dt);
    case "CLIMB":
      return updateClimb(state, ac, dt);

    // Standing still until the controller says otherwise
    case "AWAITING_GATE":
    case "READY":
    case "AWAITING_TAXI":
    case "HOLD_SHORT":
      ac.speed = 0;
      return;

    case "CRASHED":
      ac.speed = 0;
      ac.crashTimer -= dt;
      return;
    case "DEPARTED":
      return;
  }
}

/** Takes away aircraft that were handed off, and wrecks once they are cleared. */
function removeFinished(state: SimState): void {
  for (const ac of listAircraft(state)) {
    if (ac.phase === "DEPARTED" || (ac.phase === "CRASHED" && ac.crashTimer <= 0)) {
      releaseGate(state, ac);
      state.aircraft.delete(ac.id);
    }
  }
}
