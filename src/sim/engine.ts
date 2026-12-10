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
  DEPARTURE_HANDOFF_RADIUS,
  EXITS,
  GATE_IDS,
  GATES,
  HOLD_SHORT_NODE,
  LINE_UP_NODE,
  RUNWAY,
  WAIT_NODE,
  buildAirportGraph,
  isOnRunway,
} from "./airport";
import {
  AIRCRAFT_TYPES,
  AIR_SEP_HORIZONTAL,
  AIR_SEP_VERTICAL,
  CLOCK_FACTOR,
  DESCENT_RATE,
  EVENT_INTERVAL,
  FUEL_EMERGENCY_WINDOW,
  GLIDE_SLOPE,
  GROUND_FOLLOW_CONE,
  GROUND_FOLLOW_DISTANCE,
  ON_TIME_TOLERANCE,
  PUSHBACK_SPEED,
  SCORE,
  SHORT_FINAL,
  SIM_STEP,
  START_CLOCK_MINUTES,
  TAXI_ACCEL,
  TAXI_DECEL,
  TAXI_SPEED,
  TAXI_TURN_SPEED,
} from "./constants";
import { simClock } from "./clock";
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
import { generateSchedule, type ScheduledFlight } from "./schedule";
import type {
  AircraftPerformance,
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
  SimEvent,
  SimSnapshot,
  Stats,
  TurnaroundTask,
  Weather,
  WeatherKind,
} from "./types";
import {
  WEATHER_LABEL,
  brakingFactor,
  finalRisk,
  makeWeather,
  nextWeatherKind,
  takeoffFactor,
  taxiFactor,
  weatherDuration,
  weatherNotice,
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
}

const TURNAROUND_PLAN: ReadonlyArray<{ key: TurnaroundTask["key"]; label: string; from: number; to: number }> = [
  { key: "DEBOARD", label: "승객 하차", from: 0, to: 0.25 },
  { key: "BAGGAGE", label: "수하물", from: 0.05, to: 0.5 },
  { key: "FUEL", label: "급유", from: 0.15, to: 0.55 },
  { key: "CLEAN", label: "기내 청소", from: 0.28, to: 0.62 },
  { key: "BOARD", label: "탑승", from: 0.62, to: 1 },
];

const AIRBORNE: ReadonlySet<Phase> = new Set(["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "CLIMB"]);
const GROUND_MOVING: ReadonlySet<Phase> = new Set(["TAXI_IN", "TAXI_OUT", "LINE_UP"]);

const MAX_EVENTS = 60;

export interface SimulationOptions {
  seed?: number;
  schedule?: ScheduledFlight[];
  /** Weather changes and random operational events. Off by default (tests). */
  randomEvents?: boolean;
  weather?: WeatherKind;
}

/** Operational events the engine can throw at the controller. */
export type RandomEventKind = "FUEL_EMERGENCY" | "GATE_FAILURE" | "MAINTENANCE" | "RUNWAY_INSPECTION" | "ORIGIN_DELAY";

export interface CommandResult {
  ok: boolean;
  reason?: string;
}

export class Simulation {
  readonly graph: TaxiGraph;
  time = 0;
  timeScale = 2;
  paused = false;

  private readonly aircraft = new Map<string, Aircraft>();
  private readonly schedule: ScheduledFlight[];
  private scheduleIndex = 0;
  private readonly gateOwner = new Map<GateId, string | null>(GATE_IDS.map((g) => [g, null]));
  private readonly rng: Rng;
  private events: SimEvent[] = [];
  private eventSeq = 0;
  private accumulator = 0;
  private readonly separationPairs = new Set<string>();
  /** Separate stream so events never disturb the flight schedule's randomness. */
  private readonly eventRng: Rng;
  private readonly randomEvents: boolean;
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
    score: 0,
  };

  constructor(options: SimulationOptions = {}) {
    const seed = options.seed ?? 24;
    this.graph = buildAirportGraph();
    this.rng = new Rng(seed ^ 0x9e3779b9);
    this.schedule = (options.schedule ?? generateSchedule(seed)).map((f) => ({ ...f }));
    this.eventRng = new Rng(seed ^ 0x5bd1e995);
    this.randomEvents = options.randomEvents ?? false;
    this.weather = makeWeather(this.eventRng, options.weather ?? "CLEAR");
    if (this.randomEvents) {
      this.nextWeatherAt = weatherDuration(this.eventRng, this.weather.kind);
      this.nextEventAt = this.eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]);
    }
    this.spawnDue();
    this.log("info", `공항 운영을 시작합니다. 사용 활주로 09, ${WEATHER_LABEL[this.weather.kind]}.`, []);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /** Advances by real elapsed seconds, scaled by timeScale, in fixed steps. */
  advance(realSeconds: number): void {
    if (this.paused) return;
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
    this.time += dt;
    this.updateEnvironment();
    this.spawnDue();
    for (const ac of this.aircraft.values()) this.updateAircraft(ac, dt);
    this.updateTrafficHolds();
    this.detectConflicts();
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
    if (!ac) return { ok: false, reason: "해당 항공기가 없습니다" };
    if (!this.availableCommands(ac).includes(cmd.type)) {
      return { ok: false, reason: `${ac.callsign}: 현재 단계(${ac.phase})에서 불가능한 지시` };
    }
    switch (cmd.type) {
      case "CLEAR_TO_LAND":
        ac.clearedToLand = true;
        if (ac.phase === "HOLDING") ac.phase = "APPROACH";
        this.log("info", `${ac.callsign}, runway 09 cleared to land.`, [ac.id]);
        return { ok: true };
      case "HOLD":
        this.enterHold(ac);
        this.log("info", `${ac.callsign}, hold as published.`, [ac.id]);
        return { ok: true };
      case "GO_AROUND":
        this.goAround(ac, "관제 지시");
        return { ok: true };
      case "ASSIGN_GATE":
        return this.assignGate(ac, cmd.gate);
      case "HOLD_POSITION":
        ac.holdPosition = true;
        this.log("info", `${ac.callsign}, hold position.`, [ac.id]);
        return { ok: true };
      case "RESUME_TAXI":
        ac.holdPosition = false;
        this.log("info", `${ac.callsign}, continue taxi.`, [ac.id]);
        return { ok: true };
      case "PUSHBACK": {
        ac.phase = "PUSHBACK";
        ac.flight.offBlock = this.time;
        const delay = this.recordMovement(ac.flight.std, this.time);
        this.log("info", `${ac.callsign}, pushback approved.${delay}`, [ac.id]);
        return { ok: true };
      }
      case "TAXI_TO_RUNWAY": {
        const from = GATES[ac.gate ?? "G1"].laneNode;
        const path = this.graph.findPath(from, HOLD_SHORT_NODE);
        if (!path) return { ok: false, reason: "경로 없음" };
        ac.route = path.slice(1);
        ac.phase = "TAXI_OUT";
        this.log("info", `${ac.callsign}, taxi to holding point runway 09.`, [ac.id]);
        return { ok: true };
      }
      case "LINE_UP_AND_WAIT":
        ac.route = this.graph.findPath(HOLD_SHORT_NODE, LINE_UP_NODE)!.slice(1);
        ac.phase = "LINE_UP";
        this.log("info", `${ac.callsign}, runway 09 line up and wait.`, [ac.id]);
        return { ok: true };
      case "CLEARED_FOR_TAKEOFF":
        ac.clearedTakeoff = true;
        if (ac.phase === "HOLD_SHORT") {
          ac.route = this.graph.findPath(HOLD_SHORT_NODE, LINE_UP_NODE)!.slice(1);
          ac.phase = "LINE_UP";
        }
        this.log("info", `${ac.callsign}, runway 09 cleared for takeoff.`, [ac.id]);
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
    if (this.runwayClosure) {
      const needsRunway: ReadonlySet<CommandType> = new Set(["CLEAR_TO_LAND", "LINE_UP_AND_WAIT", "CLEARED_FOR_TAKEOFF"]);
      return out.filter((c) => !needsRunway.has(c));
    }
    return out;
  }

  /** Aircraft currently occupying the runway (incl. departures before the far end). */
  runwayOccupants(): Aircraft[] {
    return this.list().filter(
      (ac) =>
        ac.phase !== "CRASHED" &&
        ((ac.onGround && isOnRunway(ac.x, ac.y)) || (ac.phase === "CLIMB" && ac.x < RUNWAY.endX && ac.alt < 300)),
    );
  }

  snapshot(sinceEventId = 0): SimSnapshot {
    const occupants = this.runwayOccupants().map((a) => a.id);
    return {
      time: this.time,
      clockMinutes: START_CLOCK_MINUTES + (this.time * CLOCK_FACTOR) / 60,
      timeScale: this.timeScale,
      paused: this.paused,
      aircraft: this.list().map((ac) => this.aircraftSnapshot(ac)),
      gates: GATE_IDS.map((id) => {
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
      weather: { ...this.weather },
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
      turnaroundTotal: perf.turnaround,
      maintenanceDone: false,
      shortFinalWarned: false,
      finalRiskChecked: false,
      emergency: null,
      crashTimer: 0,
      departureFix: {
        x: RUNWAY.endX + 7000,
        y: this.rng.range(-5000, 5000),
      },
    };

    if (f.startGate) {
      const gate = GATES[f.startGate];
      ac.phase = "TURNAROUND";
      ac.callsign = f.departureCallsign;
      ac.x = gate.x;
      ac.y = gate.y;
      ac.heading = Math.PI / 2;
      ac.onGround = true;
      ac.gate = f.startGate;
      ac.turnaroundElapsed = (f.startProgress ?? 0) * perf.turnaround;
      this.gateOwner.set(f.startGate, ac.id);
    } else {
      const theta = this.rng.range(0.05, 1.1); // from the west / north-west, clear of the hold
      ac.x = APPROACH.ifX - Math.cos(theta) * ARRIVAL_SPAWN_DISTANCE;
      ac.y = Math.sin(theta) * ARRIVAL_SPAWN_DISTANCE;
      ac.alt = 1500;
      ac.speed = perf.vApproach + 15;
      ac.heading = Math.atan2(-ac.y, APPROACH.ifX - ac.x);
      this.log("info", `${ac.callsign} (${perf.code}, ${f.origin}발) 접근 관제 구역 진입.`, [ac.id]);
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
          this.log("info", `${ac.callsign}, 활주로 09 정지선 대기 중.`, [ac.id]);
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
    const tx = clamp(ac.x + 3000, APPROACH.ifX, APPROACH.fafX);
    steerTo(ac, tx, 0, dt);
    speedTo(ac, ac.perf.vApproach + (ac.x < APPROACH.ifX - 3000 ? 15 : 0), dt);
    // Stay at holding level until clear of the holding area.
    const nearHold =
      ac.holdAlt !== null &&
      dist2d(ac.x, ac.y, APPROACH.hold.x, APPROACH.hold.y) < APPROACH.hold.radius + 1200;
    if (!nearHold) ac.holdAlt = null;
    altitudeTo(ac, ac.holdAlt ?? APPROACH.ifAlt, dt, DESCENT_RATE);
    advance(ac, dt);
    ac.pitch = 0;

    const aligned = Math.cos(ac.heading) > 0.3;
    const inCorridor =
      ac.x >= APPROACH.ifX - 1500 && ac.x <= RUNWAY.thresholdX - 2500 && Math.abs(ac.y) < 2500;
    if (ac.clearedToLand && aligned && inCorridor) {
      const d0 = RUNWAY.touchdownX - ac.x;
      ac.final = { d0, e0: ac.y, a0: ac.alt };
      ac.phase = "FINAL";
      ac.finalRiskChecked = false;
      ac.holdAlt = null;
      return;
    }
    if (ac.clearedToLand && ac.x > RUNWAY.thresholdX - 2500) {
      this.goAround(ac, "불안정 접근");
      return;
    }
    if (!ac.clearedToLand && ac.x >= APPROACH.ifX - 800 && Math.abs(ac.y) < 3000) {
      this.enterHold(ac);
      this.log("warn", `${ac.callsign} 착륙 허가 없음 — 체공 대기 진입.`, [ac.id]);
    }
  }

  private enterHold(ac: Aircraft): void {
    const used = new Set(
      this.list()
        .filter((o) => o !== ac && o.phase === "HOLDING" && o.holdAlt !== null)
        .map((o) => o.holdAlt),
    );
    let level = APPROACH.holdBaseAlt;
    while (used.has(level)) level += APPROACH.holdStep;
    ac.holdAlt = level;
    ac.phase = "HOLDING";
    ac.clearedToLand = false;
  }

  private updateHolding(ac: Aircraft, dt: number): void {
    const { x: cx, y: cy, radius } = APPROACH.hold;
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
    ac.x += ac.speed * dt;
    const d = Math.max(0, RUNWAY.touchdownX - ac.x);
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
      this.log("alert", `${ac.callsign} 단거리 최종접근 — 활주로 점유 중! 복행 검토 필요.`, [
        ac.id,
        ...others.map((o) => o.id),
      ]);
    }

    const risk = finalRisk(this.weather.kind);
    if (risk && !ac.finalRiskChecked && ac.alt < risk.height) {
      ac.finalRiskChecked = true;
      if (this.eventRng.next() < risk.chance) {
        this.goAround(ac, risk.reason);
        return;
      }
    }

    if (ac.x >= RUNWAY.touchdownX) this.touchdown(ac, others);
  }

  private touchdown(ac: Aircraft, runwayOthers: Aircraft[]): void {
    ac.phase = "LANDING";
    ac.onGround = true;
    ac.alt = 0;
    ac.y = 0;
    ac.heading = 0;
    ac.pitch = 0;
    ac.verticalSpeed = 0;
    ac.final = null;
    ac.flight.ata = this.time;
    this.stats.arrivals++;
    if (runwayOthers.length > 0) {
      this.incident("RUNWAY_INCURSION", `${ac.callsign} 활주로 점유 중 착륙 — 활주로 침범!`, [
        ac,
        ...runwayOthers,
      ]);
    }
    const delay = this.recordMovement(ac.flight.sta, this.time);
    this.log("info", `${ac.callsign} 착륙.${delay}`, [ac.id]);
    if (ac.emergency) {
      if (!ac.emergency.overdue) {
        this.stats.score += SCORE.emergencyLanded;
        this.log("info", `${ac.callsign} 비상 착륙 완료 — 신속 처리 (+${SCORE.emergencyLanded}).`, [ac.id]);
      }
      ac.emergency = null;
    }
    this.chooseExit(ac);
  }

  private chooseExit(ac: Aircraft): void {
    for (const exit of EXITS) {
      const node = this.graph.node(exit.runwayNode);
      const stopDist = (ac.speed ** 2 - exit.maxSpeed ** 2) / (2 * this.landingDecel(ac));
      if (node.x - ac.x >= stopDist + 50 || exit === EXITS[EXITS.length - 1]) {
        ac.exitNode = exit.runwayNode;
        ac.exitSpeed = exit.maxSpeed;
        return;
      }
    }
  }

  private updateLanding(ac: Aircraft, dt: number): void {
    const node = this.graph.node(ac.exitNode!);
    const remaining = node.x - ac.x;
    const decel = this.landingDecel(ac);
    const vMax = Math.sqrt(ac.exitSpeed ** 2 + 2 * decel * Math.max(0, remaining));
    ac.speed = Math.min(vMax, approach(ac.speed, ac.exitSpeed * 0.9, decel * dt));
    ac.speed = Math.max(ac.speed, 3);
    ac.x += ac.speed * dt;
    if (ac.x >= node.x) {
      ac.x = node.x;
      const goal = ac.gate ? GATES[ac.gate].node : WAIT_NODE;
      const path = this.graph.findPath(ac.exitNode!, goal)!;
      ac.route = path.slice(1);
      ac.phase = "TAXI_IN";
      ac.exitNode = null;
    }
  }

  private arriveTaxiIn(ac: Aircraft): void {
    if (ac.gate && ac.x === GATES[ac.gate].x && ac.y === GATES[ac.gate].y) {
      ac.phase = "TURNAROUND";
      ac.turnaroundElapsed = 0;
      ac.turnaroundTotal = ac.perf.turnaround;
      ac.callsign = ac.flight.departureCallsign;
      ac.speed = 0;
      this.log("info", `${ac.flight.arrivalCallsign} ${ac.gate} 주기 완료 → 지상 조업 시작 (${ac.callsign}).`, [ac.id]);
    } else {
      ac.phase = "AWAITING_GATE";
      ac.speed = 0;
      this.log("warn", `${ac.callsign} 게이트 미배정 — 유도로 대기 중.`, [ac.id]);
    }
  }

  private updateTurnaround(ac: Aircraft, dt: number): void {
    ac.speed = 0;
    groundTurnToward(ac, Math.PI / 2, dt);
    ac.turnaroundElapsed += dt;
    if (ac.turnaroundElapsed >= ac.turnaroundTotal) {
      ac.phase = "READY";
      this.log("info", `${ac.callsign} 지상 조업 완료 — 푸시백 요청.`, [ac.id]);
    }
  }

  private updatePushback(ac: Aircraft, dt: number): void {
    const lane = this.graph.node(GATES[ac.gate!].laneNode);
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
    turnToward(ac, Math.PI, dt, (25 * Math.PI) / 180);
    if (Math.abs(wrapAngle(ac.heading - Math.PI)) < 0.01) {
      ac.heading = Math.PI;
      ac.phase = "AWAITING_TAXI";
      this.releaseGate(ac);
      this.log("info", `${ac.callsign} 푸시백 완료 — 지상 이동 허가 대기.`, [ac.id]);
    }
  }

  private updateLineUp(ac: Aircraft, dt: number): void {
    if (ac.route.length > 0) {
      this.followRoute(ac, dt, 8);
      return;
    }
    ac.speed = 0;
    groundTurnToward(ac, 0, dt);
    if (ac.clearedTakeoff && Math.abs(ac.heading) < 0.05) {
      ac.heading = 0;
      ac.phase = "TAKEOFF_ROLL";
      const others = this.runwayOccupants().filter((o) => o !== ac);
      if (others.length > 0) {
        this.incident("RUNWAY_INCURSION", `${ac.callsign} 활주로 점유 중 이륙 개시 — 활주로 침범!`, [ac, ...others]);
      }
    }
  }

  private updateTakeoffRoll(ac: Aircraft, dt: number): void {
    ac.speed += ac.perf.takeoffAccel * takeoffFactor(this.weather.kind) * dt;
    ac.x += ac.speed * dt;
    ac.y = approach(ac.y, 0, 2 * dt);
    if (ac.speed >= ac.perf.vRotate) {
      ac.phase = "CLIMB";
      ac.onGround = false;
      ac.flight.atd = this.time;
      this.stats.departures++;
      this.log("info", `${ac.callsign} 이륙 → ${ac.flight.destination}.`, [ac.id]);
    }
  }

  private updateClimb(ac: Aircraft, dt: number): void {
    if (ac.x > RUNWAY.endX + 1500) steerTo(ac, ac.departureFix.x, ac.departureFix.y, dt);
    speedTo(ac, ac.perf.vClimb, dt, 2);
    ac.verticalSpeed = approach(ac.verticalSpeed, ac.perf.climbRate, 4 * dt);
    ac.alt += ac.verticalSpeed * dt;
    ac.pitch = approach(ac.pitch, 0.22, 0.2 * dt);
    advance(ac, dt);
    if (Math.hypot(ac.x, ac.y) > DEPARTURE_HANDOFF_RADIUS) {
      ac.phase = "DEPARTED";
      this.log("info", `${ac.callsign} 출발 관제로 이양.`, [ac.id]);
    }
  }

  private goAround(ac: Aircraft, reason: string): void {
    ac.phase = "GO_AROUND";
    ac.clearedToLand = false;
    ac.final = null;
    ac.shortFinalWarned = false;
    ac.finalRiskChecked = false;
    ac.waypoints = APPROACH.missed.map((w) => ({ ...w }));
    this.log("warn", `${ac.callsign} 복행 (${reason}).`, [ac.id]);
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
    return ac.perf.landingDecel * brakingFactor(this.weather.kind);
  }

  /** Forces a weather condition now (tests, scenarios). */
  setWeather(kind: WeatherKind): void {
    this.weather = makeWeather(this.eventRng, kind);
    this.log(kind === "CLEAR" || kind === "CLOUDY" ? "info" : "warn", weatherNotice(this.weather), []);
    if (this.randomEvents) this.nextWeatherAt = this.time + weatherDuration(this.eventRng, kind);
  }

  private updateEnvironment(): void {
    if (this.time >= this.nextWeatherAt) this.setWeather(nextWeatherKind(this.eventRng, this.weather.kind));

    if (this.runwayClosure && this.time >= this.runwayClosure.until) {
      this.runwayClosure = null;
      this.log("info", "활주로 09 점검 완료 — 운영 재개.", []);
    }
    for (const [gate, until] of this.gateOutOfService) {
      if (this.time >= until) {
        this.gateOutOfService.delete(gate);
        this.log("info", `${gate} 탑승교 복구 — 다시 배정할 수 있습니다.`, []);
      }
    }
    for (const ac of this.aircraft.values()) {
      const e = ac.emergency;
      if (e && !e.overdue && !ac.onGround && this.time >= e.deadline) {
        e.overdue = true;
        this.incident("EMERGENCY_DELAY", `${ac.callsign} 연료 비상 — 제한 시간 내 착륙 실패! 연료 고갈 위험.`, [ac]);
      }
    }

    if (this.time >= this.nextEventAt) {
      const options = this.eventCandidates();
      if (options.length > 0) this.triggerEvent(this.eventRng.weighted(options));
      this.nextEventAt = this.time + this.eventRng.range(EVENT_INTERVAL[0], EVENT_INTERVAL[1]);
    }
  }

  private emergencyActive(): boolean {
    return this.list().some((a) => a.emergency && !a.onGround);
  }

  private eventCandidates(): Array<readonly [RandomEventKind, number]> {
    const out: Array<readonly [RandomEventKind, number]> = [];
    if (this.fuelEmergencyCandidates().length > 0) out.push(["FUEL_EMERGENCY", 2]);
    if (this.freeGates().length > 0 && this.gateOutOfService.size === 0) out.push(["GATE_FAILURE", 1.5]);
    if (this.maintenanceCandidates().length > 0) out.push(["MAINTENANCE", 2]);
    if (this.runwayInspectionPossible()) out.push(["RUNWAY_INSPECTION", 1.5]);
    if (this.originDelayCandidates().length > 0) out.push(["ORIGIN_DELAY", 1]);
    return out;
  }

  private fuelEmergencyCandidates(): Aircraft[] {
    if (this.emergencyActive()) return [];
    return this.list().filter((a) => (a.phase === "APPROACH" || a.phase === "HOLDING") && !a.emergency);
  }

  private freeGates(): GateId[] {
    return GATE_IDS.filter((g) => !this.gateOwner.get(g) && !this.gateOutOfService.has(g));
  }

  private maintenanceCandidates(): Aircraft[] {
    return this.list().filter(
      (a) => a.phase === "TURNAROUND" && !a.maintenanceDone && a.turnaroundElapsed < a.turnaroundTotal * 0.7,
    );
  }

  private runwayInspectionPossible(): boolean {
    if (this.runwayClosure || this.emergencyActive()) return false;
    if (this.runwayOccupants().length > 0) return false;
    return !this.list().some((a) => a.phase === "LINE_UP" || a.phase === "TAKEOFF_ROLL" || a.phase === "LANDING");
  }

  private originDelayCandidates(): ScheduledFlight[] {
    return this.schedule
      .slice(this.scheduleIndex)
      .filter((f) => f.sta !== null && f.spawnTime - this.time > 20 && f.spawnTime - this.time < 600);
  }

  /** Fires one operational event now. Returns false when nothing qualifies. */
  triggerEvent(kind: RandomEventKind): boolean {
    switch (kind) {
      case "FUEL_EMERGENCY": {
        const pool = this.fuelEmergencyCandidates();
        if (pool.length === 0) return false;
        const ac = this.eventRng.pick(pool);
        ac.emergency = {
          kind: "FUEL",
          declaredAt: this.time,
          deadline: this.time + FUEL_EMERGENCY_WINDOW,
          overdue: false,
        };
        this.log(
          "alert",
          `MAYDAY — ${ac.callsign} 연료 비상 선언. ${simClock(ac.emergency.deadline)}까지 착륙시켜야 합니다.`,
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
        this.log("warn", `${gate} 탑승교 고장 — ${simClock(until)}까지 사용할 수 없습니다.`, []);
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
          `${ac.callsign} 기체 결함 정비 — 출발 예정 ${simClock(before)} → ${simClock(ac.flight.std)}.`,
          [ac.id],
        );
        return true;
      }
      case "RUNWAY_INSPECTION": {
        if (!this.runwayInspectionPossible()) return false;
        const reason = this.eventRng.next() < 0.6 ? "조류 충돌 신고" : "활주로 이물질(FOD) 신고";
        const until = this.time + this.eventRng.range(60, 100);
        this.runwayClosure = { reason, until };
        this.log("alert", `${reason} — 활주로 09 점검, ${simClock(until)}까지 폐쇄.`, []);
        for (const ac of this.list()) {
          if (ac.phase === "FINAL") this.goAround(ac, "활주로 폐쇄");
          else if (ac.clearedToLand) {
            ac.clearedToLand = false;
            this.log("warn", `${ac.callsign}, 착륙 허가 취소 — 활주로 폐쇄.`, [ac.id]);
          }
        }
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
        const rest = this.schedule.splice(this.scheduleIndex);
        rest.sort((a, b) => a.spawnTime - b.spawnTime);
        this.schedule.push(...rest);
        this.log(
          "info",
          `${f.arrivalCallsign} 출발지(${f.origin}) 지연 — 도착 예정 ${simClock(before)} → ${simClock(f.sta)}.`,
          [],
        );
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

    let target = maxSpeed * taxiFactor(this.weather.kind);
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
    const until = this.gateOutOfService.get(gate);
    if (until !== undefined) return { ok: false, reason: `${gate} 탑승교 고장 — ${simClock(until)}까지 사용 불가` };
    const owner = this.gateOwner.get(gate);
    if (owner && owner !== ac.id) {
      return { ok: false, reason: `${gate} 사용 중 (${this.aircraft.get(owner)?.callsign ?? owner})` };
    }
    if (ac.phase === "TAXI_IN" || ac.phase === "AWAITING_GATE") {
      const from = ac.phase === "AWAITING_GATE" ? WAIT_NODE : ac.route[0];
      if (!from) return { ok: false, reason: "경로 계산 불가" };
      const path = this.graph.findPath(from, GATES[gate].node);
      if (!path) return { ok: false, reason: `${gate}까지 경로 없음 (이미 지나침)` };
      ac.route = ac.phase === "AWAITING_GATE" ? path.slice(1) : path;
      ac.phase = "TAXI_IN";
    }
    this.releaseGate(ac);
    ac.gate = gate;
    this.gateOwner.set(gate, ac.id);
    this.log("info", `${ac.callsign}, ${gate} 배정.`, [ac.id]);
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
            this.incident("SEPARATION_LOSS", `${a.callsign} / ${b.callsign} 분리 간격 위반!`, [a, b]);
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
    this.incident("COLLISION", `${a.callsign}와(과) ${b.callsign} 충돌!`, [a, b]);
  }

  private incident(kind: IncidentKind, message: string, involved: Aircraft[]): void {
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
  private recordMovement(scheduled: number | null, actual: number): string {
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
      return delayMin > 0 ? ` (+${delayMin}분, 정시)` : " (정시)";
    }
    const lateMin = ((delay - ON_TIME_TOLERANCE) * CLOCK_FACTOR) / 60;
    this.stats.score -= Math.round(lateMin * SCORE.delayPerMinute);
    return ` (지연 +${delayMin}분)`;
  }

  private log(level: EventLevel, message: string, aircraftIds: string[]): void {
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
    const turnaround =
      ac.phase === "TURNAROUND" || ac.phase === "READY"
        ? TURNAROUND_PLAN.map((t) => ({
            key: t.key,
            label: t.label,
            progress: clamp((ac.turnaroundElapsed / ac.turnaroundTotal - t.from) / (t.to - t.from), 0, 1),
          }))
        : null;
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
