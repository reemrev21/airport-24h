/**
 * Simulation engine: a deterministic fixed-step model of the airport.
 *
 * Every aircraft runs through a finite state machine (see `Phase`).
 * Transitions happen either automatically (reaching a fix, finishing a
 * turnaround) or on a controller command. The engine never prevents unsafe
 * clearances — it detects their consequences (incursions, separation losses,
 * collisions) and scores them.
 */
import {
  APPROACH,
  ARRIVAL_SPAWN_DISTANCE,
  type AirportLayout,
  DEPARTURE_HANDOFF_RADIUS,
  RUNWAY,
  RUNWAYS,
  type RunwayExit,
  type RunwayOps,
  airportLayout,
  isOnRunway,
} from "./airport";
import {
  AIRCRAFT_TYPES,
  AIR_SEP_HORIZONTAL,
  AIR_SEP_VERTICAL,
  ARFF_INSPECTION,
  CLOCK_FACTOR,
  DEICE_TIME,
  DESCENT_RATE,
  ENGINE_FAILURE_WINDOW,
  EVENT_INTERVAL,
  FUEL_EMERGENCY_WINDOW,
  GLIDE_SLOPE,
  GROUND_FOLLOW_CONE,
  GROUND_FOLLOW_DISTANCE,
  ON_TIME_TOLERANCE,
  PUSHBACK_SPEED,
  RUNWAY_CHANGE_MIN,
  SCORE,
  SHORT_FINAL,
  SIM_STEP,
  SNOW_BUILDUP,
  SNOW_CLEARING_AT,
  SNOW_CLEARING_FORCED,
  SNOW_MELT,
  START_CLOCK_MINUTES,
  TAXI_ACCEL,
  TAXI_DECEL,
  TAXI_SPEED,
  TAXI_TURN_SPEED,
} from "./constants";
import { type Text, tx, type Words } from "@/i18n/text";
import { AutoController } from "./autopilot";
import { evaluateSession } from "./evaluation";
import { setClockStart, simClock } from "./clock";
import type { TaxiGraph } from "./graph";
import {
  advance,
  altitudeTo,
  approach,
  clamp,
  dist2d,
  groundTurnToward,
  speedTo,
  steerTo,
  turnToward,
  wrapAngle,
} from "./motion";
import { Rng } from "./rng";
import { type ScriptedEvent, type SessionRules, sessionStatus } from "./modes";
import { APPROACH_DURATION, generateSchedule, makeFlight, type ScheduledFlight } from "./schedule";
import type {
  AircraftPerformance,
  Evaluation,
  FacilityId,
  AircraftSnapshot,
  Command,
  CommandType,
  Emergency,
  EventLevel,
  FlightInfo,
  GateId,
  IncidentKind,
  Phase,
  RunwayClosure,
  RunwayId,
  SimEvent,
  SimSnapshot,
  Stats,
  TurnaroundTask,
  Weather,
  WeatherKind,
} from "./types";
import {
  STRONG_WIND,
  TAILWIND_LIMIT,
  brakingFactor,
  finalRisk,
  headwind,
  makeWeather,
  nextWeatherKind,
  takeoffFactor,
  taxiFactor,
  weatherDuration,
  weatherName,
  weatherNotice,
  windLabel,
} from "./weather";

interface Waypoint {
  x: number;
  y: number;
  alt: number;
}

export interface Aircraft {
  id: string;
  callsign: string;
  perf: AircraftPerformance;
  flight: FlightInfo;
  phase: Phase;
  x: number;
  y: number;
  alt: number;
  heading: number;
  pitch: number;
  speed: number;
  verticalSpeed: number;
  onGround: boolean;
  gate: GateId | null;
  clearedToLand: boolean;
  clearedTakeoff: boolean;
  holdPosition: boolean;
  trafficHold: boolean;
  /** Remaining taxi route (node ids, next target first). */
  route: string[];
  /** Missed-approach / departure waypoints. */
  waypoints: Waypoint[];
  holdAlt: number | null;
  final: { d0: number; e0: number; a0: number } | null;
  exitNode: string | null;
  exitSpeed: number;
  turnaroundElapsed: number;
  /** Turnaround length incl. any maintenance extension, sim seconds. */
  turnaroundTotal: number;
  maintenanceDone: boolean;
  shortFinalWarned: boolean;
  /** Weather-related missed approach already rolled for this final. */
  finalRiskChecked: boolean;
  emergency: Emergency | null;
  crashTimer: number;
  departureFix: { x: number; y: number };
  /** Direction of the runway it took off from (+1 east, -1 west). */
  climbDir: 1 | -1;
  /** De-icing added to this turnaround, sim seconds (0 = none). */
  deiceTime: number;
  /** Bird strike: debris check due when it vacates the runway, then an airframe check at the gate. */
  birdStrike: "RUNWAY" | "GATE" | null;
}

const TURNAROUND_PLAN: ReadonlyArray<{ key: TurnaroundTask["key"]; from: number; to: number }> = [
  { key: "DEBOARD", from: 0, to: 0.25 },
  { key: "BAGGAGE", from: 0.05, to: 0.5 },
  { key: "FUEL", from: 0.15, to: 0.55 },
  { key: "CLEAN", from: 0.28, to: 0.62 },
  { key: "BOARD", from: 0.62, to: 1 },
];

const AIRBORNE: ReadonlySet<Phase> = new Set(["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "CLIMB"]);
const GROUND_MOVING: ReadonlySet<Phase> = new Set(["TAXI_IN", "TAXI_OUT", "LINE_UP"]);

const MAX_EVENTS = 60;

export interface SimulationOptions {
  seed?: number;
  schedule?: ScheduledFlight[];
  /** Random operational events. Off by default (tests). */
  randomEvents?: boolean;
  /** Weather changes by itself. Defaults to `randomEvents`. */
  weatherChanges?: boolean;
  weather?: WeatherKind;
  /** Clock hour at sim time 0. */
  startHour?: number;
  /** Automatic controller issues the clearances. */
  autopilot?: boolean;
  /** Events fired at set times (scenarios). */
  script?: ScriptedEvent[];
  /** Game mode rules; none means an open-ended session. */
  rules?: SessionRules;
  /** Airport facilities (career mode); the opening field by default. */
  facilities?: FacilityId[];
}

const OPEN_SESSION: SessionRules = {
  mode: "sandbox",
  title: tx("mode.title.sandbox"),
  endsAt: null,
  strikesMax: null,
  evaluate: () => ({ goals: [], result: null }),
};

/** Movements due in the last 20 game minutes don't count towards throughput yet. */
const DUE_SLACK = (20 * 60) / CLOCK_FACTOR;

/** Sim seconds a scripted event keeps being retried before it is dropped. */
const SCRIPT_PATIENCE = 180;

/** Operational events the engine can throw at the controller. */
export type RandomEventKind =
  | "FUEL_EMERGENCY"
  | "ENGINE_FAILURE"
  | "GATE_FAILURE"
  | "MAINTENANCE"
  | "RUNWAY_INSPECTION"
  | "BIRD_STRIKE"
  | "STRONG_WIND"
  | "ORIGIN_DELAY"
  | "DIVERSION";

/** Phases that keep a runway change from happening yet. */
const BLOCKS_RUNWAY_CHANGE: ReadonlySet<Phase> = new Set([
  "FINAL",
  "LANDING",
  "TAXI_IN",
  "AWAITING_GATE",
  "LINE_UP",
  "TAKEOFF_ROLL",
]);

/** Clearances that use the runway. */
const NEEDS_RUNWAY: ReadonlySet<CommandType> = new Set(["CLEAR_TO_LAND", "LINE_UP_AND_WAIT", "CLEARED_FOR_TAKEOFF"]);

export interface CommandResult {
  ok: boolean;
  reason?: Words;
}

export class Simulation {
  /** Taxi graph per direction of operations; `graph` is the one in use. */
  private readonly graphs: Record<RunwayId, TaxiGraph>;
  runway: RunwayId = "09";
  /** Announced change of direction, waiting for the field to clear. */
  runwayChange: { to: RunwayId; since: number } | null = null;
  /** Snow cover on the runway, 0..1. */
  runwaySnow = 0;
  private snowClearRate = 0;
  private diversionSeq = 0;
  time = 0;
  timeScale = 2;
  paused = false;

  private readonly aircraft = new Map<string, Aircraft>();
  private readonly schedule: ScheduledFlight[];
  private scheduleIndex = 0;
  private readonly gateOwner = new Map<GateId, string | null>();
  /** Gates and taxi graphs of this airport. */
  readonly layout: AirportLayout;
  readonly facilities: ReadonlySet<FacilityId>;
  private readonly rng: Rng;
  private events: SimEvent[] = [];
  private eventSeq = 0;
  private accumulator = 0;
  private readonly separationPairs = new Set<string>();
  /** Separate stream so events never disturb the flight schedule's randomness. */
  private readonly eventRng: Rng;
  private readonly randomEvents: boolean;
  private readonly weatherChanges: boolean;
  private readonly script: ScriptedEvent[];
  private scriptRetryAt = 0;
  private readonly rules: SessionRules;
  private evaluated: ReturnType<SessionRules["evaluate"]> = { goals: [], result: null };
  private graded: Evaluation | null = null;
  private autopilot: AutoController | null = null;
  private readonly clockStart: number;
  weather: Weather;
  private nextWeatherAt = Infinity;
  private nextEventAt = Infinity;
  runwayClosure: RunwayClosure | null = null;
  private readonly gateOutOfService = new Map<GateId, number>();
  readonly stats: Stats = {
    arrivals: 0,
    departures: 0,
    onTimeMovements: 0,
    completedMovements: 0,
    totalDelay: 0,
    collisions: 0,
    runwayIncursions: 0,
    separationLosses: 0,
    emergencyFailures: 0,
    emergencyLandings: 0,
    score: 0,
  };

  constructor(options: SimulationOptions = {}) {
    const seed = options.seed ?? 24;
    const startHour = options.startHour ?? START_CLOCK_MINUTES / 60;
    this.clockStart = startHour * 60;
    setClockStart(this.clockStart);
    this.facilities = new Set(options.facilities ?? []);
    this.layout = airportLayout({
      extraGates: this.facilities.has("EXTRA_GATES"),
      heavyGate: this.facilities.has("HEAVY_GATE"),
    });
    for (const g of this.layout.gateIds) this.gateOwner.set(g, null);
    this.graphs = this.layout.graphs;
    this.rng = new Rng(seed ^ 0x9e3779b9);
    this.schedule = (options.schedule ?? generateSchedule(seed, startHour)).map((f) => ({ ...f }));
    this.eventRng = new Rng(seed ^ 0x5bd1e995);
    this.randomEvents = options.randomEvents ?? false;
    this.weatherChanges = options.weatherChanges ?? this.randomEvents;
    this.script = (options.script ?? []).map((e) => ({ ...e })).sort((a, b) => a.at - b.at);
    this.rules = options.rules ?? OPEN_SESSION;
    this.weather = makeWeather(this.eventRng, options.weather ?? "CLEAR");
    if (this.weatherChanges) this.nextWeatherAt = weatherDuration(this.eventRng, this.weather.kind);
    if (this.randomEvents) this.nextEventAt = this.eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]);
    this.evaluated = this.rules.evaluate(this.stats, 0);
    if (options.autopilot) this.autopilot = new AutoController(this);
    this.spawnDue();
    this.log("info", tx("sim.opening", { weather: weatherName(this.weather.kind) }), []);
  }

  get graph(): TaxiGraph {
    return this.graphs[this.runway];
  }

  /** Operations data of the runway in use. */
  get rw(): RunwayOps {
    return RUNWAYS[this.runway];
  }

  /**
   * Landings and departures the schedule had due by now, leaving the last
   * stretch out: a flight due a moment ago can't be held against anyone.
   */
  dueMovements(): number {
    const by = this.time - DUE_SLACK;
    let n = 0;
    for (const f of this.schedule) {
      if (f.sta !== null && f.sta <= by) n++;
      if (f.std <= by) n++;
    }
    return n;
  }

  /** The controller's grade, once the session is over (the stats stop changing then). */
  private evaluation(): Evaluation | null {
    if (!this.ended) return null;
    this.graded ??= evaluateSession(this.stats, this.dueMovements());
    return this.graded;
  }

  /** Where an arrival without a gate waits, for the runway in use. */
  get waitNode(): string {
    return this.layout.wait[this.runway];
  }

  /** Turnaround time of a type at this airport (more ground crew, quicker). */
  private turnaroundOf(perf: AircraftPerformance): number {
    return this.facilities.has("GROUND_CREW") ? Math.round(perf.turnaround * 0.8) : perf.turnaround;
  }

  /** Exit speed: high-speed exits let traffic leave the runway sooner. */
  private exitSpeedOf(exit: RunwayExit): number {
    return this.facilities.has("RAPID_EXITS") && exit.maxSpeed >= 15 ? exit.maxSpeed * 1.45 : exit.maxSpeed;
  }

  /** World x → position along the runway in use (09 frame). */
  private u(x: number): number {
    return this.rw.dir * x;
  }

  /** Position along the runway in use (09 frame) → world x. */
  private wx(u: number): number {
    return this.rw.dir * u;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /** The session is over (a scenario's verdict, an endless run's end). */
  get ended(): boolean {
    return this.evaluated.result !== null;
  }

  get autopilotOn(): boolean {
    return this.autopilot !== null;
  }

  /** Hands the clearances to the automatic controller, or back to the player. */
  setAutopilot(on: boolean): void {
    if (on === this.autopilotOn) return;
    this.autopilot = on ? new AutoController(this) : null;
    this.log("info", tx(on ? "sim.autopilotOn" : "sim.autopilotOff"), []);
  }

  /** Gate exists in service (not broken). Occupancy is `gateOwnerOf`. */
  gateUsable(gate: GateId): boolean {
    return !this.gateOutOfService.has(gate) && !this.gateOwner.get(gate);
  }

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

  step(dt: number): void {
    if (this.ended) return;
    this.time += dt;
    this.updateEnvironment(dt);
    this.spawnDue();
    this.autopilot?.update();
    for (const ac of this.aircraft.values()) this.updateAircraft(ac, dt);
    this.updateTrafficHolds();
    this.detectConflicts();
    this.judge();
    for (const ac of [...this.aircraft.values()]) {
      if (ac.phase === "DEPARTED" || (ac.phase === "CRASHED" && ac.crashTimer <= 0)) {
        this.releaseGate(ac);
        this.aircraft.delete(ac.id);
      }
    }
  }

  get(id: string): Aircraft | undefined {
    return this.aircraft.get(id);
  }

  list(): Aircraft[] {
    return [...this.aircraft.values()];
  }

  gateOwnerOf(gate: GateId): string | null {
    return this.gateOwner.get(gate) ?? null;
  }

  command(cmd: Command): CommandResult {
    const ac = this.aircraft.get(cmd.aircraftId);
    if (!ac) return { ok: false, reason: tx("sim.cmd.noAircraft") };
    if (!this.availableCommands(ac).includes(cmd.type)) {
      return { ok: false, reason: tx("sim.cmd.notNow", { cs: ac.callsign, phase: tx(`ui.phase.${ac.phase}`) }) };
    }
    switch (cmd.type) {
      case "CLEAR_TO_LAND":
        ac.clearedToLand = true;
        if (ac.phase === "HOLDING") ac.phase = "APPROACH";
        this.log("info", tx("sim.atc.clearedToLand", { cs: ac.callsign, rwy: this.runway }), [ac.id]);
        return { ok: true };
      case "HOLD":
        this.enterHold(ac);
        this.log("info", tx("sim.atc.hold", { cs: ac.callsign }), [ac.id]);
        return { ok: true };
      case "GO_AROUND":
        this.goAround(ac, tx("sim.reason.atc"));
        return { ok: true };
      case "ASSIGN_GATE":
        return this.assignGate(ac, cmd.gate);
      case "HOLD_POSITION":
        ac.holdPosition = true;
        this.log("info", tx("sim.atc.holdPosition", { cs: ac.callsign }), [ac.id]);
        return { ok: true };
      case "RESUME_TAXI":
        ac.holdPosition = false;
        this.log("info", tx("sim.atc.continueTaxi", { cs: ac.callsign }), [ac.id]);
        return { ok: true };
      case "PUSHBACK": {
        ac.phase = "PUSHBACK";
        ac.flight.offBlock = this.time;
        const delay = this.recordMovement(ac.flight.std, this.time);
        this.log("info", tx("sim.atc.pushback", { cs: ac.callsign, delay }), [ac.id]);
        return { ok: true };
      }
      case "TAXI_TO_RUNWAY": {
        const from = this.layout.gates[ac.gate ?? "G1"].laneNode;
        const path = this.graph.findPath(from, this.rw.holdShort);
        if (!path) return { ok: false, reason: tx("sim.cmd.noRoute") };
        ac.route = path.slice(1);
        ac.phase = "TAXI_OUT";
        this.log("info", tx("sim.atc.taxi", { cs: ac.callsign, rwy: this.runway }), [ac.id]);
        return { ok: true };
      }
      case "LINE_UP_AND_WAIT":
        ac.route = this.graph.findPath(this.rw.holdShort, this.rw.lineUp)!.slice(1);
        ac.phase = "LINE_UP";
        this.log("info", tx("sim.atc.lineUp", { cs: ac.callsign, rwy: this.runway }), [ac.id]);
        return { ok: true };
      case "CLEARED_FOR_TAKEOFF":
        ac.clearedTakeoff = true;
        if (ac.phase === "HOLD_SHORT") {
          ac.route = this.graph.findPath(this.rw.holdShort, this.rw.lineUp)!.slice(1);
          ac.phase = "LINE_UP";
        }
        this.log("info", tx("sim.atc.takeoff", { cs: ac.callsign, rwy: this.runway }), [ac.id]);
        return { ok: true };
    }
  }

  availableCommands(ac: Aircraft): CommandType[] {
    const out: CommandType[] = [];
    const canAssignGate = ["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "LANDING", "TAXI_IN", "AWAITING_GATE"];
    switch (ac.phase) {
      case "APPROACH":
        if (!ac.clearedToLand) out.push("CLEAR_TO_LAND");
        out.push("HOLD");
        break;
      case "HOLDING":
        out.push("CLEAR_TO_LAND");
        break;
      case "FINAL":
        out.push("GO_AROUND");
        break;
      case "TAXI_IN":
      case "TAXI_OUT":
        out.push(ac.holdPosition ? "RESUME_TAXI" : "HOLD_POSITION");
        break;
      case "READY":
        out.push("PUSHBACK");
        break;
      case "AWAITING_TAXI":
        out.push("TAXI_TO_RUNWAY");
        break;
      case "HOLD_SHORT":
        out.push("LINE_UP_AND_WAIT", "CLEARED_FOR_TAKEOFF");
        break;
      case "LINE_UP":
        if (!ac.clearedTakeoff) out.push("CLEARED_FOR_TAKEOFF");
        break;
      default:
        break;
    }
    if (canAssignGate.includes(ac.phase)) out.push("ASSIGN_GATE");
    if (this.runwayClosure || this.runwayChange) {
      // While the field turns around, one already lined up may still go.
      const lastOut = !this.runwayClosure && ac.phase === "LINE_UP";
      return out.filter((c) => !NEEDS_RUNWAY.has(c) || (lastOut && c === "CLEARED_FOR_TAKEOFF"));
    }
    return out;
  }

  /** Aircraft currently occupying the runway (incl. departures before the far end). */
  runwayOccupants(): Aircraft[] {
    return this.list().filter(
      (ac) =>
        ac.phase !== "CRASHED" &&
        ((ac.onGround && isOnRunway(ac.x, ac.y)) ||
          (ac.phase === "CLIMB" && ac.climbDir * ac.x < RUNWAY.endX && ac.alt < 300)),
    );
  }

  snapshot(sinceEventId = 0): SimSnapshot {
    const occupants = this.runwayOccupants().map((a) => a.id);
    return {
      time: this.time,
      clockMinutes: this.clockStart + (this.time * CLOCK_FACTOR) / 60,
      clockStart: this.clockStart,
      session: sessionStatus(this.rules, this.autopilotOn, this.evaluated, this.stats, this.evaluation()),
      triggerable: this.triggerable(),
      timeScale: this.timeScale,
      paused: this.paused,
      aircraft: this.list().map((ac) => this.aircraftSnapshot(ac)),
      gates: this.layout.gateIds.map((id) => {
        const owner = this.gateOwner.get(id) ?? null;
        const ownerAc = owner ? this.aircraft.get(owner) : undefined;
        const atGate = ownerAc && ["TURNAROUND", "READY", "PUSHBACK"].includes(ownerAc.phase);
        return {
          id,
          occupiedBy: atGate ? owner : null,
          reservedBy: atGate ? null : owner,
          outOfServiceUntil: this.gateOutOfService.get(id) ?? null,
        };
      }),
      runwayOccupiedBy: occupants,
      runwayClosure: this.runwayClosure ? { ...this.runwayClosure } : null,
      runway: this.runway,
      runwayChange: this.runwayChange?.to ?? null,
      runwaySnow: this.runwaySnow,
      weather: { ...this.weather },
      facilities: [...this.facilities],
      stats: { ...this.stats },
      events: this.events.filter((e) => e.id > sinceEventId),
      upcoming: this.schedule
        .slice(this.scheduleIndex, this.scheduleIndex + 6)
        .filter((f) => f.sta !== null)
        .map((f) => ({
          callsign: f.arrivalCallsign,
          type: f.type,
          kind: "ARR" as const,
          scheduled: f.sta!,
          origin: f.origin,
        })),
    };
  }

  // ── Spawning ──────────────────────────────────────────────────────────────

  private spawnDue(): void {
    while (this.scheduleIndex < this.schedule.length && this.schedule[this.scheduleIndex]!.spawnTime <= this.time) {
      this.spawn(this.schedule[this.scheduleIndex]!);
      this.scheduleIndex++;
    }
  }

  private spawn(f: ScheduledFlight): Aircraft {
    const perf = AIRCRAFT_TYPES[f.type];
    const ac: Aircraft = {
      id: f.id,
      callsign: f.arrivalCallsign,
      perf,
      flight: {
        arrivalCallsign: f.arrivalCallsign,
        departureCallsign: f.departureCallsign,
        airline: f.airline.name,
        origin: f.origin,
        destination: f.destination,
        sta: f.sta,
        std: f.std,
        ata: null,
        offBlock: null,
        atd: null,
      },
      phase: "APPROACH",
      x: 0,
      y: 0,
      alt: 0,
      heading: 0,
      pitch: 0,
      speed: 0,
      verticalSpeed: 0,
      onGround: false,
      gate: null,
      clearedToLand: false,
      clearedTakeoff: false,
      holdPosition: false,
      trafficHold: false,
      route: [],
      waypoints: [],
      holdAlt: null,
      final: null,
      exitNode: null,
      exitSpeed: 0,
      turnaroundElapsed: 0,
      turnaroundTotal: this.turnaroundOf(perf),
      maintenanceDone: false,
      shortFinalWarned: false,
      finalRiskChecked: false,
      emergency: null,
      crashTimer: 0,
      departureFix: {
        // Beyond the handoff radius, so a departure is handed off before it reaches the fix.
        x: RUNWAY.endX + 12000,
        y: this.rng.range(-5000, 5000),
      },
      climbDir: 1,
      deiceTime: 0,
      birdStrike: null,
    };

    if (f.startGate) {
      const gate = this.layout.gates[f.startGate];
      ac.phase = "TURNAROUND";
      ac.callsign = f.departureCallsign;
      ac.x = gate.x;
      ac.y = gate.y;
      ac.heading = Math.PI / 2;
      ac.onGround = true;
      ac.gate = f.startGate;
      ac.turnaroundElapsed = (f.startProgress ?? 0) * ac.turnaroundTotal;
      this.gateOwner.set(f.startGate, ac.id);
    } else {
      // From beyond the approach end and north of it, clear of the hold.
      const theta = this.rng.range(0.05, 1.1);
      const ifX = this.wx(APPROACH.ifX);
      ac.x = ifX - this.rw.dir * Math.cos(theta) * ARRIVAL_SPAWN_DISTANCE;
      ac.y = Math.sin(theta) * ARRIVAL_SPAWN_DISTANCE;
      ac.alt = 1500;
      ac.speed = perf.vApproach + 15;
      ac.heading = Math.atan2(-ac.y, ifX - ac.x);
      this.log("info", tx("sim.entered", { cs: ac.callsign, type: perf.code, origin: f.origin }), [ac.id]);
    }
    this.aircraft.set(ac.id, ac);
    return ac;
  }

  // ── State machine ─────────────────────────────────────────────────────────

  private updateAircraft(ac: Aircraft, dt: number): void {
    switch (ac.phase) {
      case "APPROACH":
        return this.updateApproach(ac, dt);
      case "HOLDING":
        return this.updateHolding(ac, dt);
      case "FINAL":
        return this.updateFinal(ac, dt);
      case "GO_AROUND":
        return this.updateGoAround(ac, dt);
      case "LANDING":
        return this.updateLanding(ac, dt);
      case "TAXI_IN":
        if (this.followRoute(ac, dt)) this.arriveTaxiIn(ac);
        return;
      case "AWAITING_GATE":
        ac.speed = 0;
        return;
      case "TURNAROUND":
        return this.updateTurnaround(ac, dt);
      case "READY":
      case "AWAITING_TAXI":
      case "HOLD_SHORT":
        ac.speed = 0;
        return;
      case "PUSHBACK":
        return this.updatePushback(ac, dt);
      case "TAXI_OUT":
        if (this.followRoute(ac, dt)) {
          ac.phase = "HOLD_SHORT";
          this.log("info", tx("sim.holdingShort", { cs: ac.callsign, rwy: this.runway }), [ac.id]);
        }
        return;
      case "LINE_UP":
        return this.updateLineUp(ac, dt);
      case "TAKEOFF_ROLL":
        return this.updateTakeoffRoll(ac, dt);
      case "CLIMB":
        return this.updateClimb(ac, dt);
      case "CRASHED":
        ac.speed = 0;
        ac.crashTimer -= dt;
        return;
      case "DEPARTED":
        return;
    }
  }

  private updateApproach(ac: Aircraft, dt: number): void {
    // Vector toward a lead point on the extended centreline: intercepts the localizer.
    const u = this.u(ac.x);
    // On the far side after the runway was turned around: downwind south of the field, then in.
    const outbound = Math.cos(ac.heading - this.rw.heading) < 0;
    const downwind = u > RUNWAY.thresholdX || (outbound && u > APPROACH.fafX - 1500);
    if (downwind) {
      steerTo(ac, this.wx(APPROACH.fafX - 2500), APPROACH.hold.y, dt);
    } else {
      const tu = clamp(u + 3000, APPROACH.ifX, APPROACH.fafX);
      steerTo(ac, this.wx(tu), 0, dt);
    }
    speedTo(ac, ac.perf.vApproach + (u < APPROACH.ifX - 3000 ? 15 : 0), dt);
    // Stay at holding level until clear of the holding area.
    const nearHold =
      ac.holdAlt !== null &&
      dist2d(ac.x, ac.y, this.wx(APPROACH.hold.x), APPROACH.hold.y) < APPROACH.hold.radius + 1200;
    if (!nearHold) ac.holdAlt = null;
    altitudeTo(ac, ac.holdAlt ?? APPROACH.ifAlt, dt, DESCENT_RATE);
    advance(ac, dt);
    ac.pitch = 0;

    const aligned = Math.cos(ac.heading - this.rw.heading) > 0.3;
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
      this.goAround(ac, tx("sim.reason.unstable"));
      return;
    }
    if (!ac.clearedToLand && u >= APPROACH.ifX - 800 && Math.abs(ac.y) < 3000) {
      this.enterHold(ac);
      this.log("warn", tx("sim.holdNoClearance", { cs: ac.callsign }), [ac.id]);
    }
  }

  private enterHold(ac: Aircraft): void {
    // Levels still held by anyone in the holding area, including aircraft just
    // cleared out of it that keep their level until clear of the others.
    const used = new Set(
      this.list()
        .filter((o) => o !== ac && o.holdAlt !== null && (o.phase === "HOLDING" || o.phase === "APPROACH"))
        .map((o) => o.holdAlt),
    );
    let level = APPROACH.holdBaseAlt;
    while (used.has(level)) level += APPROACH.holdStep;
    ac.holdAlt = level;
    ac.phase = "HOLDING";
    ac.clearedToLand = false;
  }

  private updateHolding(ac: Aircraft, dt: number): void {
    const { y: cy, radius } = APPROACH.hold;
    const cx = this.wx(APPROACH.hold.x);
    const phi = Math.atan2(ac.y - cy, ac.x - cx);
    const lead = phi + 0.4; // counter-clockwise pursuit
    steerTo(ac, cx + Math.cos(lead) * radius, cy + Math.sin(lead) * radius, dt);
    speedTo(ac, ac.perf.vApproach, dt);
    altitudeTo(ac, ac.holdAlt ?? APPROACH.holdBaseAlt, dt, DESCENT_RATE);
    advance(ac, dt);
    ac.pitch = 0;
  }

  private updateFinal(ac: Aircraft, dt: number): void {
    const f = ac.final!;
    speedTo(ac, ac.perf.vRef, dt, 0.8);
    const prevX = ac.x;
    const prevY = ac.y;
    const prevAlt = ac.alt;
    ac.x += this.rw.dir * ac.speed * dt;
    const d = Math.max(0, RUNWAY.touchdownX - this.u(ac.x));
    const k = f.d0 > 0 ? (d / f.d0) ** 2 : 0;
    ac.y = f.e0 * k;
    const glide = d * Math.tan(GLIDE_SLOPE);
    const glide0 = f.d0 * Math.tan(GLIDE_SLOPE);
    ac.alt = Math.max(0, glide + (f.a0 - glide0) * k);
    ac.heading = Math.atan2(ac.y - prevY, ac.x - prevX);
    ac.verticalSpeed = (ac.alt - prevAlt) / dt;
    ac.pitch = 0.05;

    const others = this.runwayOccupants().filter((o) => o !== ac);
    if (!ac.shortFinalWarned && d < SHORT_FINAL && others.length > 0) {
      ac.shortFinalWarned = true;
      this.log("alert", tx("sim.shortFinalOccupied", { cs: ac.callsign }), [
        ac.id,
        ...others.map((o) => o.id),
      ]);
    }

    const risk = finalRisk(this.weather, this.facilities.has("CAT3"));
    if (risk && !ac.finalRiskChecked && ac.alt < risk.height) {
      ac.finalRiskChecked = true;
      // An emergency lands whatever the weather.
      if (!ac.emergency && this.eventRng.next() < risk.chance) {
        this.goAround(ac, risk.reason);
        return;
      }
    }

    if (this.u(ac.x) >= RUNWAY.touchdownX) this.touchdown(ac, others);
  }

  private touchdown(ac: Aircraft, runwayOthers: Aircraft[]): void {
    ac.phase = "LANDING";
    ac.onGround = true;
    ac.alt = 0;
    ac.y = 0;
    ac.heading = this.rw.heading;
    ac.pitch = 0;
    ac.verticalSpeed = 0;
    ac.final = null;
    ac.flight.ata = this.time;
    this.stats.arrivals++;
    if (runwayOthers.length > 0) {
      this.incident("RUNWAY_INCURSION", tx("sim.incursionLanding", { cs: ac.callsign }), [
        ac,
        ...runwayOthers,
      ]);
    }
    const delay = this.recordMovement(ac.flight.sta, this.time);
    this.log("info", tx("sim.landed", { cs: ac.callsign, delay }), [ac.id]);
    ac.exitNode = null;
    if (ac.emergency) {
      if (!ac.emergency.overdue) {
        this.stats.score += SCORE.emergencyLanded;
        this.stats.emergencyLandings++;
        this.log("info", tx("sim.emergencyLanded", { cs: ac.callsign, pts: SCORE.emergencyLanded }), [ac.id]);
      }
      // An engine failure stops on the runway for the fire crews (updateLanding).
      if (ac.emergency.kind === "ENGINE") return;
      ac.emergency = null;
    }
    this.chooseExit(ac);
  }

  /** First exit ahead the aircraft can make at its current speed (else the last one). */
  private chooseExit(ac: Aircraft): void {
    const exits = this.rw.exits;
    const decel = this.landingDecel(ac);
    let pick = exits[exits.length - 1]!;
    for (const exit of exits) {
      const ahead = this.u(this.graph.node(exit.runwayNode).x) - this.u(ac.x);
      if (ahead <= 1) continue;
      const stopDist = (ac.speed ** 2 - this.exitSpeedOf(exit) ** 2) / (2 * decel);
      if (ahead >= stopDist + 50) {
        pick = exit;
        break;
      }
    }
    ac.exitNode = pick.runwayNode;
    ac.exitSpeed = this.exitSpeedOf(pick);
  }

  private updateLanding(ac: Aircraft, dt: number): void {
    const dir = this.rw.dir;
    if (!ac.exitNode) {
      // Engine failure: brake to a stop on the runway and wait for the fire crews.
      ac.speed = approach(ac.speed, 0, this.landingDecel(ac) * dt);
      ac.x += dir * ac.speed * dt;
      if (ac.speed > 0) return;
      const e = ac.emergency;
      if (e && e.kind === "ENGINE" && e.inspectUntil === null) {
        e.inspectUntil = this.time + ARFF_INSPECTION;
        this.log(
          "warn",
          tx("sim.arffInspecting", { cs: ac.callsign, until: simClock(e.inspectUntil) }),
          [ac.id],
        );
      }
      if (e && e.inspectUntil !== null && this.time < e.inspectUntil) return;
      if (e) {
        ac.emergency = null;
        this.log("info", tx("sim.arffDone", { cs: ac.callsign }), [ac.id]);
      }
      this.chooseExit(ac);
      return;
    }
    const node = this.graph.node(ac.exitNode);
    const remaining = this.u(node.x) - this.u(ac.x);
    const decel = this.landingDecel(ac);
    const vMax = Math.sqrt(ac.exitSpeed ** 2 + 2 * decel * Math.max(0, remaining));
    ac.speed = Math.min(vMax, approach(ac.speed, ac.exitSpeed * 0.9, decel * dt));
    ac.speed = Math.max(ac.speed, 3);
    ac.x += dir * ac.speed * dt;
    if (this.u(ac.x) >= this.u(node.x)) {
      ac.x = node.x;
      const goal = ac.gate ? this.layout.gates[ac.gate].node : this.waitNode;
      const path = this.graph.findPath(ac.exitNode, goal)!;
      ac.route = path.slice(1);
      ac.phase = "TAXI_IN";
      ac.exitNode = null;
      if (ac.birdStrike === "RUNWAY") {
        ac.birdStrike = "GATE";
        this.closeRunway("BIRD_STRIKE", tx("sim.reason.birdDebris"), this.time + this.eventRng.range(60, 90));
      }
    }
  }

  private arriveTaxiIn(ac: Aircraft): void {
    const gate = ac.gate ? this.layout.gates[ac.gate] : null;
    if (gate && ac.x === gate.x && ac.y === gate.y) {
      ac.phase = "TURNAROUND";
      ac.clearedToLand = false;
      ac.turnaroundElapsed = 0;
      ac.turnaroundTotal = this.turnaroundOf(ac.perf);
      ac.deiceTime = 0;
      ac.callsign = ac.flight.departureCallsign;
      ac.speed = 0;
      this.log("info", tx("sim.onStand", { arr: ac.flight.arrivalCallsign, gate: ac.gate ?? "", cs: ac.callsign }), [ac.id]);
      if (ac.birdStrike === "GATE") {
        ac.birdStrike = null;
        ac.maintenanceDone = true;
        const extra = Math.round(this.eventRng.range(50, 90));
        ac.turnaroundTotal += extra;
        this.log(
          "warn",
          tx("sim.birdCheck", { cs: ac.callsign, min: Math.round((extra * CLOCK_FACTOR) / 60) }),
          [ac.id],
        );
      }
    } else {
      ac.phase = "AWAITING_GATE";
      ac.speed = 0;
      this.log("warn", tx("sim.noGate", { cs: ac.callsign }), [ac.id]);
    }
  }

  private updateTurnaround(ac: Aircraft, dt: number): void {
    ac.speed = 0;
    groundTurnToward(ac, Math.PI / 2, dt);
    ac.turnaroundElapsed += dt;
    if (this.weather.kind === "SNOW" && ac.deiceTime === 0 && ac.turnaroundElapsed < ac.turnaroundTotal) {
      const deice = this.facilities.has("SNOW_FLEET") ? DEICE_TIME / 2 : DEICE_TIME;
      ac.deiceTime = deice;
      ac.turnaroundTotal += deice;
      this.log(
        "info",
        tx("sim.deice", { cs: ac.callsign, min: Math.round((deice * CLOCK_FACTOR) / 60) }),
        [ac.id],
      );
    }
    if (ac.turnaroundElapsed >= ac.turnaroundTotal) {
      ac.phase = "READY";
      this.log("info", tx("sim.ready", { cs: ac.callsign }), [ac.id]);
    }
  }

  private updatePushback(ac: Aircraft, dt: number): void {
    const lane = this.graph.node(this.layout.gates[ac.gate!].laneNode);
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
    const facing = wrapAngle(this.rw.heading + Math.PI);
    turnToward(ac, facing, dt, (25 * Math.PI) / 180);
    if (Math.abs(wrapAngle(ac.heading - facing)) < 0.01) {
      ac.heading = facing;
      ac.phase = "AWAITING_TAXI";
      this.releaseGate(ac);
      this.log("info", tx("sim.pushedBack", { cs: ac.callsign }), [ac.id]);
    }
  }

  private updateLineUp(ac: Aircraft, dt: number): void {
    if (ac.route.length > 0) {
      this.followRoute(ac, dt, 8);
      return;
    }
    ac.speed = 0;
    groundTurnToward(ac, this.rw.heading, dt);
    if (ac.clearedTakeoff && Math.abs(wrapAngle(ac.heading - this.rw.heading)) < 0.05) {
      ac.heading = this.rw.heading;
      ac.phase = "TAKEOFF_ROLL";
      const others = this.runwayOccupants().filter((o) => o !== ac);
      if (others.length > 0) {
        this.incident("RUNWAY_INCURSION", tx("sim.incursionTakeoff", { cs: ac.callsign }), [ac, ...others]);
      }
    }
  }

  private updateTakeoffRoll(ac: Aircraft, dt: number): void {
    ac.speed += ac.perf.takeoffAccel * takeoffFactor(this.weather.kind) * dt;
    ac.x += this.rw.dir * ac.speed * dt;
    ac.y = approach(ac.y, 0, 2 * dt);
    if (ac.speed >= ac.perf.vRotate) {
      ac.phase = "CLIMB";
      ac.onGround = false;
      ac.climbDir = this.rw.dir;
      ac.departureFix.x = this.rw.dir * (RUNWAY.endX + 12000);
      ac.flight.atd = this.time;
      this.stats.departures++;
      this.log("info", tx("sim.tookOff", { cs: ac.callsign, dest: ac.flight.destination }), [ac.id]);
    }
  }

  private updateClimb(ac: Aircraft, dt: number): void {
    if (ac.climbDir * ac.x > RUNWAY.endX + 1500) steerTo(ac, ac.departureFix.x, ac.departureFix.y, dt);
    speedTo(ac, ac.perf.vClimb, dt, 2);
    ac.verticalSpeed = approach(ac.verticalSpeed, ac.perf.climbRate, 4 * dt);
    ac.alt += ac.verticalSpeed * dt;
    ac.pitch = approach(ac.pitch, 0.22, 0.2 * dt);
    advance(ac, dt);
    if (Math.hypot(ac.x, ac.y) > DEPARTURE_HANDOFF_RADIUS) {
      ac.phase = "DEPARTED";
      this.log("info", tx("sim.handoff", { cs: ac.callsign }), [ac.id]);
    }
  }

  private goAround(ac: Aircraft, reason: Text): void {
    ac.phase = "GO_AROUND";
    ac.clearedToLand = false;
    ac.final = null;
    ac.shortFinalWarned = false;
    ac.finalRiskChecked = false;
    ac.waypoints = APPROACH.missed.map((w) => ({ x: this.wx(w.x), y: w.y, alt: w.alt }));
    this.log("warn", tx("sim.goAround", { cs: ac.callsign, reason }), [ac.id]);
  }

  private updateGoAround(ac: Aircraft, dt: number): void {
    const wp = ac.waypoints[0];
    if (!wp) {
      this.enterHold(ac);
      return;
    }
    steerTo(ac, wp.x, wp.y, dt);
    speedTo(ac, ac.perf.vApproach + 10, dt);
    altitudeTo(ac, wp.alt, dt, ac.perf.climbRate);
    ac.pitch = approach(ac.pitch, ac.verticalSpeed > 2 ? 0.15 : 0, 0.3 * dt);
    advance(ac, dt);
    if (dist2d(ac.x, ac.y, wp.x, wp.y) < 900) ac.waypoints.shift();
  }

  // ── Environment & random events ───────────────────────────────────────────

  private landingDecel(ac: Aircraft): number {
    return ac.perf.landingDecel * brakingFactor(this.weather.kind, this.runwaySnow);
  }

  /** Forces a weather condition now (tests, scenarios). */
  setWeather(kind: WeatherKind): void {
    this.weather = makeWeather(this.eventRng, kind);
    this.log(kind === "CLEAR" || kind === "CLOUDY" ? "info" : "warn", weatherNotice(this.weather), []);
    if (this.weatherChanges) this.nextWeatherAt = this.time + weatherDuration(this.eventRng, kind);
  }

  /** Fires scripted events that are due; one that cannot happen yet is retried. */
  private runScript(): void {
    if (this.time < this.scriptRetryAt) return;
    while (this.script.length > 0 && this.script[0]!.at <= this.time) {
      const e = this.script[0]!;
      if (e.weather) {
        this.setWeather(e.weather);
        delete e.weather;
      }
      const done = !e.event || this.triggerEvent(e.event);
      if (!done && this.time - e.at < SCRIPT_PATIENCE) {
        this.scriptRetryAt = this.time + 5;
        return;
      }
      this.script.shift();
    }
  }

  /** Lets the mode's rules judge the session; a verdict stops the clock. */
  private judge(): void {
    this.evaluated = this.rules.evaluate(this.stats, this.time);
    const r = this.evaluated.result;
    if (r) {
      this.paused = true;
      this.log(r.outcome === "won" ? "info" : "alert", tx("sim.sessionEnd", { title: r.title, reason: r.reason }), []);
    }
  }

  private updateEnvironment(dt: number): void {
    if (this.time >= this.nextWeatherAt) this.setWeather(nextWeatherKind(this.eventRng, this.weather.kind));
    this.runScript();

    this.updateSnow(dt);

    const closure = this.runwayClosure;
    if (closure && this.time >= closure.until) {
      this.runwayClosure = null;
      if (closure.kind === "SNOW_REMOVAL") this.runwaySnow = 0;
      this.log("info", tx("sim.runwayReopened", { rwy: this.runway, done: tx(`sim.closure.done.${closure.kind}`) }), []);
    }
    for (const [gate, until] of this.gateOutOfService) {
      if (this.time >= until) {
        this.gateOutOfService.delete(gate);
        this.log("info", tx("sim.gateRestored", { gate }), []);
      }
    }
    for (const ac of this.aircraft.values()) {
      const e = ac.emergency;
      if (e && !e.overdue && !ac.onGround && this.time >= e.deadline) {
        e.overdue = true;
        this.incident("EMERGENCY_DELAY", tx(`sim.emergencyOverdue.${e.kind}`, { cs: ac.callsign }), [ac]);
      }
    }

    this.updateRunwayDirection();

    if (this.time >= this.nextEventAt) {
      const options = this.eventCandidates();
      if (options.length > 0) this.triggerEvent(this.eventRng.weighted(options));
      this.nextEventAt = this.time + this.eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]);
    }
  }

  /** Snow builds on the runway while it snows and melts after; deep snow closes it for clearing. */
  private updateSnow(dt: number): void {
    if (this.runwayClosure?.kind === "SNOW_REMOVAL") {
      this.runwaySnow = Math.max(0, this.runwaySnow - this.snowClearRate * dt);
      return;
    }
    if (this.weather.kind === "SNOW") this.runwaySnow = Math.min(1, this.runwaySnow + dt / SNOW_BUILDUP);
    else this.runwaySnow = Math.max(0, this.runwaySnow - dt / SNOW_MELT);
    if (this.runwaySnow < SNOW_CLEARING_AT || !this.runwayInspectionPossible()) return;
    // The ploughs go out between arrivals unless the cover gets too deep to wait.
    const inbound = this.list().some((a) => a.phase === "FINAL" || (a.clearedToLand && !a.onGround));
    if (!inbound || this.runwaySnow >= SNOW_CLEARING_FORCED) {
      // A bigger plough fleet clears the runway in half the time.
      const duration = this.eventRng.range(50, 80) * (this.facilities.has("SNOW_FLEET") ? 0.5 : 1);
      this.snowClearRate = this.runwaySnow / duration;
      this.closeRunway("SNOW_REMOVAL", tx("sim.reason.snowOnRunway"), this.time + duration);
    }
  }

  /** Closes the runway in use and sends approaching traffic around. */
  private closeRunway(kind: RunwayClosure["kind"], reason: Text, until: number): void {
    this.runwayClosure = { kind, reason, until };
    this.log(
      "alert",
      tx("sim.runwayClosed", { reason, rwy: this.runway, work: tx(`sim.closure.work.${kind}`), until: simClock(until) }),
      [],
    );
    for (const ac of this.list()) {
      if (ac.phase === "FINAL") this.goAround(ac, tx("sim.reason.runwayClosed"));
      else if (ac.clearedToLand) {
        ac.clearedToLand = false;
        this.log("warn", tx("sim.landingCancelledClosed", { cs: ac.callsign }), [ac.id]);
      }
    }
  }

  // ── Runway direction ──────────────────────────────────────────────────────

  /** 09 unless its tailwind is over the limit. */
  private preferredRunway(): RunwayId {
    return headwind(this.weather, RUNWAYS["09"].course) >= -TAILWIND_LIMIT ? "09" : "27";
  }

  /**
   * Announces a change of direction when the wind turns, holds new landings,
   * and turns the field around once nothing is using the runway.
   */
  private updateRunwayDirection(): void {
    const want = this.preferredRunway();
    if (want === this.runway) {
      if (this.runwayChange) {
        this.runwayChange = null;
        this.log("info", tx("sim.windEased", { rwy: this.runway }), []);
      }
      return;
    }
    if (!this.runwayChange) {
      this.runwayChange = { to: want, since: this.time };
      this.log(
        "alert",
        tx("sim.runwayChangeAnnounced", { wind: windLabel(this.weather), rwy: want }),
        [],
      );
      for (const ac of this.list()) {
        if (ac.clearedToLand && ac.phase === "APPROACH") {
          ac.clearedToLand = false;
          this.log("warn", tx("sim.landingCancelledChange", { cs: ac.callsign }), [ac.id]);
        }
      }
      return;
    }
    if (this.time - this.runwayChange.since < RUNWAY_CHANGE_MIN) return;
    if (this.list().some((a) => BLOCKS_RUNWAY_CHANGE.has(a.phase))) return;
    if (this.runwayOccupants().length > 0) return;

    const next = RUNWAYS[want];
    const graph = this.graphs[want];
    const reroutes = new Map<Aircraft, string[]>();
    for (const ac of this.list()) {
      if (ac.phase !== "TAXI_OUT" && ac.phase !== "HOLD_SHORT") continue;
      const route = this.rerouteFrom(graph, ac, next.holdShort);
      if (!route) return;
      reroutes.set(ac, route);
    }

    this.runway = want;
    this.runwayChange = null;
    for (const [ac, route] of reroutes) {
      ac.route = route;
      ac.phase = "TAXI_OUT";
    }
    this.log("alert", tx("sim.runwayChanged", { rwy: want }), []);
  }

  /** Cheapest way to `goal` in `graph` from somewhere near the aircraft. */
  private rerouteFrom(graph: TaxiGraph, ac: Aircraft, goal: string): string[] | null {
    let best: string[] | null = null;
    let bestCost = Infinity;
    for (const node of graph.nodes.values()) {
      const d = dist2d(ac.x, ac.y, node.x, node.y);
      if (d > 400) continue;
      const path = node.id === goal ? [goal] : graph.findPath(node.id, goal);
      if (!path) continue;
      let len = 0;
      for (let i = 1; i < path.length; i++) {
        const a = graph.node(path[i - 1]!);
        const b = graph.node(path[i]!);
        len += dist2d(a.x, a.y, b.x, b.y);
      }
      const cost = d * 1.5 + len;
      if (cost < bestCost) {
        bestCost = cost;
        best = path;
      }
    }
    return best;
  }

  // ── Random events ─────────────────────────────────────────────────────────

  private emergencyActive(): boolean {
    return this.list().some((a) => a.emergency && (!a.onGround || a.phase === "LANDING"));
  }

  private eventCandidates(): Array<readonly [RandomEventKind, number]> {
    const out: Array<readonly [RandomEventKind, number]> = [];
    const emergencyPool = this.emergencyCandidates().length > 0;
    if (emergencyPool) out.push(["FUEL_EMERGENCY", 1.5], ["ENGINE_FAILURE", 1]);
    if (this.freeGates().length > 0 && this.gateOutOfService.size === 0) out.push(["GATE_FAILURE", 1.5]);
    if (this.maintenanceCandidates().length > 0) out.push(["MAINTENANCE", 2]);
    if (this.runwayInspectionPossible()) out.push(["RUNWAY_INSPECTION", 1]);
    if (this.birdStrikeCandidates().length > 0) out.push(["BIRD_STRIKE", 1]);
    if (this.strongWindPossible()) out.push(["STRONG_WIND", 0.8]);
    if (this.originDelayCandidates().length > 0) out.push(["ORIGIN_DELAY", 1]);
    if (this.diversionPossible()) out.push(["DIVERSION", 0.7]);
    return out;
  }

  private emergencyCandidates(): Aircraft[] {
    if (this.emergencyActive()) return [];
    return this.list().filter((a) => (a.phase === "APPROACH" || a.phase === "HOLDING") && !a.emergency);
  }

  private freeGates(): GateId[] {
    return this.layout.gateIds.filter((g) => !this.gateOwner.get(g) && !this.gateOutOfService.has(g));
  }

  private maintenanceCandidates(): Aircraft[] {
    return this.list().filter(
      (a) => a.phase === "TURNAROUND" && !a.maintenanceDone && a.turnaroundElapsed < a.turnaroundTotal * 0.7,
    );
  }

  private runwayInspectionPossible(): boolean {
    if (this.runwayClosure || this.runwayChange || this.emergencyActive()) return false;
    if (this.runwayOccupants().length > 0) return false;
    return !this.list().some((a) => a.phase === "LINE_UP" || a.phase === "TAKEOFF_ROLL" || a.phase === "LANDING");
  }

  /** An arrival low on final with nothing else unusual going on. */
  private birdStrikeCandidates(): Aircraft[] {
    if (this.runwayClosure || this.list().some((a) => a.birdStrike)) return [];
    return this.list().filter((a) => a.phase === "FINAL" && !a.emergency && a.alt < 250);
  }

  private strongWindPossible(): boolean {
    return (
      this.runway === "09" &&
      !this.runwayChange &&
      (this.weather.kind === "CLEAR" || this.weather.kind === "CLOUDY") &&
      this.list().some((a) => !a.onGround)
    );
  }

  private originDelayCandidates(): ScheduledFlight[] {
    return this.schedule
      .slice(this.scheduleIndex)
      .filter((f) => f.sta !== null && f.spawnTime - this.time > 20 && f.spawnTime - this.time < 600);
  }

  private diversionPossible(): boolean {
    return this.diversionSeq < 6 && this.time > 120 && this.list().filter((a) => !a.onGround).length < 5;
  }

  /** Puts flights back into spawn order after one was added or moved. */
  private resortSchedule(): void {
    const rest = this.schedule.splice(this.scheduleIndex);
    rest.sort((a, b) => a.spawnTime - b.spawnTime);
    this.schedule.push(...rest);
  }

  /** The events triggerEvent would fire right now (the sandbox greys out the rest). */
  triggerable(): RandomEventKind[] {
    const emergency = this.emergencyCandidates().length > 0;
    const can: Record<RandomEventKind, boolean> = {
      FUEL_EMERGENCY: emergency,
      ENGINE_FAILURE: emergency,
      GATE_FAILURE: this.freeGates().length > 0,
      MAINTENANCE: this.maintenanceCandidates().length > 0,
      RUNWAY_INSPECTION: this.runwayInspectionPossible(),
      BIRD_STRIKE: this.birdStrikeCandidates().length > 0,
      STRONG_WIND: this.strongWindPossible(),
      ORIGIN_DELAY: this.originDelayCandidates().length > 0,
      DIVERSION: this.diversionPossible(),
    };
    return (Object.keys(can) as RandomEventKind[]).filter((k) => can[k]);
  }

  /** Fires one operational event now. Returns false when nothing qualifies. */
  triggerEvent(kind: RandomEventKind): boolean {
    switch (kind) {
      case "FUEL_EMERGENCY":
      case "ENGINE_FAILURE": {
        const pool = this.emergencyCandidates();
        if (pool.length === 0) return false;
        const ac = this.eventRng.pick(pool);
        const fuel = kind === "FUEL_EMERGENCY";
        ac.emergency = {
          kind: fuel ? "FUEL" : "ENGINE",
          declaredAt: this.time,
          deadline: this.time + (fuel ? FUEL_EMERGENCY_WINDOW : ENGINE_FAILURE_WINDOW),
          overdue: false,
          inspectUntil: null,
        };
        this.log(
          "alert",
          tx(fuel ? "sim.mayday.FUEL" : "sim.mayday.ENGINE", { cs: ac.callsign, until: simClock(ac.emergency.deadline) }),
          [ac.id],
        );
        return true;
      }
      case "GATE_FAILURE": {
        const pool = this.freeGates();
        if (pool.length === 0) return false;
        const gate = this.eventRng.pick(pool);
        const until = this.time + this.eventRng.range(150, 260);
        this.gateOutOfService.set(gate, until);
        this.log("warn", tx("sim.gateFailure", { gate, until: simClock(until) }), []);
        return true;
      }
      case "MAINTENANCE": {
        const pool = this.maintenanceCandidates();
        if (pool.length === 0) return false;
        const ac = this.eventRng.pick(pool);
        const extra = Math.round(this.eventRng.range(40, 90));
        const before = ac.flight.std;
        ac.maintenanceDone = true;
        ac.turnaroundTotal += extra;
        ac.flight.std += extra;
        this.log(
          "warn",
          tx("sim.maintenance", { cs: ac.callsign, from: simClock(before), to: simClock(ac.flight.std) }),
          [ac.id],
        );
        return true;
      }
      case "RUNWAY_INSPECTION": {
        if (!this.runwayInspectionPossible()) return false;
        const reason = tx(this.eventRng.next() < 0.5 ? "sim.reason.birds" : "sim.reason.fod");
        this.closeRunway("INSPECTION", reason, this.time + this.eventRng.range(60, 100));
        return true;
      }
      case "BIRD_STRIKE": {
        const pool = this.birdStrikeCandidates();
        if (pool.length === 0) return false;
        const ac = this.eventRng.pick(pool);
        ac.birdStrike = "RUNWAY";
        this.log(
          "alert",
          tx("sim.birdStrike", { cs: ac.callsign }),
          [ac.id],
        );
        return true;
      }
      case "STRONG_WIND": {
        if (!this.strongWindPossible()) return false;
        this.weather = {
          ...this.weather,
          windFrom: Math.round(this.eventRng.range(250, 290) / 10) * 10,
          windSpeed: Math.round(this.eventRng.range(STRONG_WIND, 34)),
        };
        if (this.weatherChanges) this.nextWeatherAt = Math.max(this.nextWeatherAt, this.time + 240);
        this.log("warn", tx("sim.strongWind", { wind: windLabel(this.weather) }), []);
        return true;
      }
      case "ORIGIN_DELAY": {
        const pool = this.originDelayCandidates();
        if (pool.length === 0) return false;
        const f = this.eventRng.pick(pool);
        const extra = Math.round(this.eventRng.range(60, 180));
        const before = f.sta!;
        f.sta = before + extra;
        f.std += extra;
        f.spawnTime += extra;
        this.resortSchedule();
        this.log(
          "info",
          tx("sim.originDelay", { cs: f.arrivalCallsign, origin: f.origin, from: simClock(before), to: simClock(f.sta) }),
          [],
        );
        return true;
      }
      case "DIVERSION": {
        if (!this.diversionPossible()) return false;
        const count = this.eventRng.int(2, 3);
        const names: string[] = [];
        const used = new Set(this.schedule.flatMap((f) => [f.arrivalCallsign, f.departureCallsign]));
        for (let i = 0; i < count; i++) {
          const spawnTime = this.time + 15 + i * this.eventRng.range(35, 60);
          const f = makeFlight(this.eventRng, used, 900 + ++this.diversionSeq, spawnTime + APPROACH_DURATION);
          this.schedule.push(f);
          names.push(f.arrivalCallsign);
        }
        this.resortSchedule();
        this.log("warn", tx("sim.diversions", { n: count, names: names.join(", ") }), []);
        return true;
      }
    }
  }

  // ── Ground movement ───────────────────────────────────────────────────────

  /**
   * Follows the remaining taxi route. Returns true once the last node is reached.
   */
  private followRoute(ac: Aircraft, dt: number, maxSpeed = TAXI_SPEED): boolean {
    if (ac.route.length === 0) {
      ac.speed = 0;
      return true;
    }
    const next = this.graph.node(ac.route[0]!);
    const toNext = dist2d(ac.x, ac.y, next.x, next.y);

    let remaining = toNext;
    let prev = next;
    for (let i = 1; i < ac.route.length; i++) {
      const n = this.graph.node(ac.route[i]!);
      remaining += dist2d(prev.x, prev.y, n.x, n.y);
      prev = n;
    }

    let target = maxSpeed * taxiFactor(this.weather.kind, this.facilities.has("CAT3"));
    // Slow for corners.
    if (ac.route.length >= 2) {
      const after = this.graph.node(ac.route[1]!);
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
      const n = this.graph.node(ac.route[0]!);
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
  private travelDirection(ac: Aircraft): number {
    if (ac.phase === "PUSHBACK") return ac.heading + Math.PI;
    if (ac.route.length > 0) {
      const n = this.graph.node(ac.route[0]!);
      if (dist2d(ac.x, ac.y, n.x, n.y) > 1) return Math.atan2(n.y - ac.y, n.x - ac.x);
    }
    return ac.heading;
  }

  /** Taxiing aircraft stop behind traffic ahead. Mutual blocks resolve by id. */
  private updateTrafficHolds(): void {
    const ground = this.list().filter((a) => a.onGround && a.phase !== "CRASHED");
    const movers = ground.filter((a) => GROUND_MOVING.has(a.phase) && a.route.length > 0);
    const blockedBy = new Map<string, Set<string>>();
    for (const a of movers) {
      const dir = this.travelDirection(a);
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

  // ── Gates ─────────────────────────────────────────────────────────────────

  private assignGate(ac: Aircraft, gate: GateId): CommandResult {
    const stand = this.layout.gates[gate];
    if (!stand) return { ok: false, reason: tx("sim.gate.unknown", { gate }) };
    if (ac.perf.code === "A380" && !stand.heavy) {
      return { ok: false, reason: tx("sim.gate.heavyOnly", { gate }) };
    }
    const until = this.gateOutOfService.get(gate);
    if (until !== undefined) return { ok: false, reason: tx("sim.gate.outOfService", { gate, until: simClock(until) }) };
    const owner = this.gateOwner.get(gate);
    if (owner && owner !== ac.id) {
      return { ok: false, reason: tx("sim.gate.inUse", { gate, cs: this.aircraft.get(owner)?.callsign ?? owner }) };
    }
    if (ac.phase === "TAXI_IN" || ac.phase === "AWAITING_GATE") {
      const from = ac.phase === "AWAITING_GATE" ? this.waitNode : ac.route[0];
      if (!from) return { ok: false, reason: tx("sim.gate.noRouteCalc") };
      const path = this.graph.findPath(from, stand.node);
      if (!path) return { ok: false, reason: tx("sim.gate.passed", { gate }) };
      ac.route = ac.phase === "AWAITING_GATE" ? path.slice(1) : path;
      ac.phase = "TAXI_IN";
    }
    this.releaseGate(ac);
    ac.gate = gate;
    this.gateOwner.set(gate, ac.id);
    this.log("info", tx("sim.gateAssigned", { cs: ac.callsign, gate }), [ac.id]);
    return { ok: true };
  }

  private releaseGate(ac: Aircraft): void {
    for (const [g, owner] of this.gateOwner) if (owner === ac.id) this.gateOwner.set(g, null);
  }

  // ── Conflict detection & scoring ─────────────────────────────────────────

  private detectConflicts(): void {
    const live = this.list().filter((a) => a.phase !== "CRASHED" && a.phase !== "DEPARTED");
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i]!;
        const b = live[j]!;
        const h = dist2d(a.x, a.y, b.x, b.y);
        const v = Math.abs(a.alt - b.alt);
        // Holding aircraft keep to the levels they were given: separated by procedure.
        if (a.phase === "HOLDING" && b.phase === "HOLDING") continue;
        const contact = (a.perf.length + b.perf.length) / 2 * 0.6;
        if (h < contact && v < 10) {
          this.crash(a, b);
          continue;
        }
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
        const airborne = AIRBORNE.has(a.phase) && AIRBORNE.has(b.phase) && a.alt > 150 && b.alt > 150;
        if (airborne && h < AIR_SEP_HORIZONTAL && v < AIR_SEP_VERTICAL) {
          if (!this.separationPairs.has(key)) {
            this.separationPairs.add(key);
            this.incident("SEPARATION_LOSS", tx("sim.separationLoss", { a: a.callsign, b: b.callsign }), [a, b]);
          }
        } else if (h > AIR_SEP_HORIZONTAL * 1.5 || v > AIR_SEP_VERTICAL * 1.5) {
          this.separationPairs.delete(key);
        }
      }
    }
  }

  private crash(a: Aircraft, b: Aircraft): void {
    for (const ac of [a, b]) {
      ac.phase = "CRASHED";
      ac.crashTimer = 15;
      ac.speed = 0;
      ac.route = [];
      this.releaseGate(ac);
    }
    this.incident("COLLISION", tx("sim.collision", { a: a.callsign, b: b.callsign }), [a, b]);
  }

  private incident(kind: IncidentKind, message: Text, involved: Aircraft[]): void {
    if (kind === "EMERGENCY_DELAY") {
      this.stats.emergencyFailures++;
      this.stats.score -= SCORE.emergencyDelay;
    } else if (kind === "COLLISION") {
      this.stats.collisions++;
      this.stats.score -= SCORE.collision;
    } else if (kind === "RUNWAY_INCURSION") {
      this.stats.runwayIncursions++;
      this.stats.score -= SCORE.runwayIncursion;
    } else {
      this.stats.separationLosses++;
      this.stats.score -= SCORE.separationLoss;
    }
    this.log("alert", message, involved.map((a) => a.id));
  }

  /** Scores a completed movement; returns a short delay note for the log. */
  private recordMovement(scheduled: number | null, actual: number): Words {
    this.stats.completedMovements++;
    this.stats.score += SCORE.movement;
    if (scheduled === null) {
      this.stats.onTimeMovements++;
      return "";
    }
    const delay = actual - scheduled;
    const delayMin = Math.round((delay * CLOCK_FACTOR) / 60);
    if (delay > 0) this.stats.totalDelay += delay;
    if (delay <= ON_TIME_TOLERANCE) {
      this.stats.onTimeMovements++;
      this.stats.score += SCORE.onTimeBonus;
      return delayMin > 0 ? tx("sim.note.onTimeLate", { min: delayMin }) : tx("sim.note.onTime");
    }
    const lateMin = ((delay - ON_TIME_TOLERANCE) * CLOCK_FACTOR) / 60;
    this.stats.score -= Math.round(lateMin * SCORE.delayPerMinute);
    return tx("sim.note.late", { min: delayMin });
  }

  private log(level: EventLevel, message: Text, aircraftIds: string[]): void {
    this.events.push({ id: ++this.eventSeq, time: this.time, level, message, aircraftIds });
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
  }

  // ── Snapshot ──────────────────────────────────────────────────────────────

  private aircraftSnapshot(ac: Aircraft): AircraftSnapshot {
    const route: Array<[number, number]> = [];
    if (ac.route.length > 0) {
      route.push([ac.x, ac.y]);
      for (const id of ac.route) {
        const n = this.graph.node(id);
        route.push([n.x, n.y]);
      }
    }
    let turnaround: TurnaroundTask[] | null = null;
    if (ac.phase === "TURNAROUND" || ac.phase === "READY") {
      // Base services fill the time before de-icing, which comes last.
      const base = ac.turnaroundTotal - ac.deiceTime;
      const f = ac.turnaroundElapsed / base;
      turnaround = TURNAROUND_PLAN.map((t) => ({
        key: t.key,
        progress: clamp((f - t.from) / (t.to - t.from), 0, 1),
      }));
      if (ac.deiceTime > 0) {
        turnaround.push({
          key: "DEICE",
          progress: clamp((ac.turnaroundElapsed - base) / ac.deiceTime, 0, 1),
        });
      }
    }
    return {
      id: ac.id,
      callsign: ac.callsign,
      type: ac.perf.code,
      phase: ac.phase,
      x: ac.x,
      y: ac.y,
      alt: ac.alt,
      heading: ac.heading,
      pitch: ac.pitch,
      speed: ac.speed,
      verticalSpeed: ac.verticalSpeed,
      onGround: ac.onGround,
      gate: ac.gate,
      clearedToLand: ac.clearedToLand,
      holdPosition: ac.holdPosition,
      trafficHold: ac.trafficHold,
      turnaround,
      flight: { ...ac.flight },
      available: this.availableCommands(ac),
      route,
      emergency: ac.emergency ? { ...ac.emergency } : null,
    };
  }
}
