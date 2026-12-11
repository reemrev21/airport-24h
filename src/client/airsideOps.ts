/**
 * Airside operations vehicles, based at the fire station south of the runway.
 * Purely visual, like the gate fleet: derived from snapshots.
 *
 * - Fire trucks stand by beside the runway while an emergency is on final and
 *   surround an aircraft that stops on the runway with an engine failure.
 * - Snow plows sweep the runway in echelon while it is closed for clearing.
 * - The ops car drives up and down the runway during other closures.
 *
 * Idle vehicles wait inside the station (hidden) and come out of its doors.
 */
import { RUNWAY } from "@/sim/airport";
import type { AircraftSnapshot, SimSnapshot } from "@/sim/types";
import { endPose, poseOn, route, type Pose2, type Segment } from "./paths";

export type OpsKind = "FireTruck" | "SnowPlow" | "OpsCar";
export type OpsStatus = "idle" | "out" | "returning";

export interface OpsVehicle {
  kind: OpsKind;
  /** Index within its kind: lane, standby spot, start delay. */
  slot: number;
  status: OpsStatus;
  /** What it was sent out for; a change of job replans the route. */
  job: string | null;
  pose: Pose2;
  segs: Segment[];
  dist: number;
  /** Seconds to wait before moving off (echelon stagger). */
  delay: number;
}

/** Station: the doors face north, toward the runway. */
export const STATION = { x: 20, y: -222, doorY: -206, width: 92, depth: 26 };
/** Paved road from the station up to the runway shoulder. */
export const STATION_ROAD = { x: STATION.x + 30, width: 44 };

const BAYS: Record<OpsKind, number[]> = {
  FireTruck: [-18, -6, 6],
  SnowPlow: [18, 30, 42],
  OpsCar: [54],
};

const SPEED: Record<OpsKind, number> = { FireTruck: 16, SnowPlow: 20, OpsCar: 14 };

/** Turn radius of a runway U-turn, m; each pass moves the lane over by twice this. */
const UTURN = 15;
/** Sweeps turn round this far short of the runway ends. */
const SWEEP_END = RUNWAY.endX - 70;

function inside(kind: OpsKind, slot: number): Pose2 {
  return { x: STATION.x + BAYS[kind][slot]!, y: STATION.y, h: Math.PI / 2 };
}

/** Just outside a bay door. */
function door(kind: OpsKind, slot: number, h: number): Pose2 {
  return { x: STATION.x + BAYS[kind][slot]!, y: STATION.doorY + 8, h };
}

export function createOpsFleet(): OpsVehicle[] {
  return (Object.keys(BAYS) as OpsKind[]).flatMap((kind) =>
    BAYS[kind].map((_, slot) => ({
      kind,
      slot,
      status: "idle" as const,
      job: null,
      pose: inside(kind, slot),
      segs: [],
      dist: 0,
      delay: 0,
    })),
  );
}

// ------------------------------------------------------------------ jobs

type Job = { id: string; goal: (v: OpsVehicle) => { via: Pose2[]; loop?: (from: Pose2) => Pose2[] } };

const emergencyPhase = (a: AircraftSnapshot) => a.phase === "FINAL" || a.phase === "LANDING";

/** Side of the runway the station is on: crews wait on this edge. */
const STANDBY_Y = -78;

function fireJob(snapshot: SimSnapshot): Job | null {
  const dir = snapshot.runway === "27" ? -1 : 1;
  const stopped = snapshot.aircraft.find((a) => a.emergency?.inspectUntil != null && a.onGround);
  if (stopped) {
    return {
      id: `attend:${stopped.id}`,
      goal: (v) => ({ via: [attendSpot(stopped, v.slot)] }),
    };
  }
  const inbound = snapshot.aircraft.find((a) => a.emergency && emergencyPhase(a));
  if (!inbound) return null;
  return {
    id: `standby:${inbound.id}:${snapshot.runway}`,
    // Spread along the stretch where a landing roll ends.
    goal: (v) => ({ via: [{ x: dir * (-450 + v.slot * 380), y: STANDBY_Y, h: Math.PI / 2 }] }),
  };
}

/**
 * Around a stopped aircraft, clear of the wingtips: ahead to port, abeam the
 * starboard engine, aft to port.
 */
const ATTEND: Array<{ fwd: number; stbd: number; aimFwd: number }> = [
  { fwd: 34, stbd: -30, aimFwd: 6 },
  { fwd: 2, stbd: 36, aimFwd: 2 },
  { fwd: -30, stbd: -34, aimFwd: -4 },
];

function attendSpot(ac: AircraftSnapshot, slot: number): Pose2 {
  const a = ATTEND[slot % ATTEND.length]!;
  const c = Math.cos(ac.heading);
  const n = Math.sin(ac.heading);
  const x = ac.x + c * a.fwd + n * a.stbd;
  const y = ac.y + n * a.fwd - c * a.stbd;
  const ax = ac.x + c * a.aimFwd;
  const ay = ac.y + n * a.aimFwd;
  return { x, y, h: Math.atan2(ay - y, ax - x) };
}

/**
 * Back-and-forth sweep of the runway on a lane, moving over by 2·UTURN at
 * each end: eastbound on `lane`, westbound on `lane + 2·UTURN`.
 */
function sweepJob(id: string, lanes: number[]): Job {
  return {
    id,
    goal: (v) => {
      const lane = lanes[v.slot] ?? 0;
      const road = Math.min(STATION.x + BAYS[v.kind][v.slot]!, STATION_ROAD.x + STATION_ROAD.width / 2 - 4);
      // North up from the station, then a right turn onto the runway, eastbound.
      return {
        via: [
          { x: road, y: -75, h: Math.PI / 2 },
          { x: road + 45, y: lane, h: 0 },
        ],
        loop: (from) => sweepLap(from, lane),
      };
    },
  };
}

function sweepLap(from: Pose2, lane: number): Pose2[] {
  const out: Pose2[] = [];
  const east = Math.cos(from.h) > 0;
  const back = lane + 2 * UTURN;
  if (east) {
    out.push({ x: SWEEP_END, y: lane, h: 0 });
    out.push({ x: SWEEP_END + UTURN, y: lane + UTURN, h: Math.PI / 2 });
    out.push({ x: SWEEP_END, y: back, h: Math.PI });
  } else {
    out.push({ x: -SWEEP_END, y: back, h: Math.PI });
    out.push({ x: -SWEEP_END - UTURN, y: lane + UTURN, h: -Math.PI / 2 });
    out.push({ x: -SWEEP_END, y: lane, h: 0 });
  }
  return out;
}

function jobFor(kind: OpsKind, snapshot: SimSnapshot): Job | null {
  const closure = snapshot.runwayClosure;
  switch (kind) {
    case "FireTruck":
      return fireJob(snapshot);
    case "SnowPlow":
      // Lead plow on the south edge, the others echeloned behind and inside it.
      return closure?.kind === "SNOW_REMOVAL" ? sweepJob(`plow:${closure.until}`, [-27, -15, -3]) : null;
    case "OpsCar":
      return closure && closure.kind !== "SNOW_REMOVAL" ? sweepJob(`ops:${closure.until}`, [-6]) : null;
  }
}

// ------------------------------------------------------------------ update

/** Each plow moves off this much after the one ahead of it, s. */
const ECHELON_DELAY = 2.5;

export function updateOpsFleet(fleet: OpsVehicle[], snapshot: SimSnapshot, dt: number): void {
  const jobs = new Map<OpsKind, Job | null>();
  for (const v of fleet) {
    if (!jobs.has(v.kind)) jobs.set(v.kind, jobFor(v.kind, snapshot));
    const job = jobs.get(v.kind)!;

    if (job && job.id !== v.job) {
      const plan = job.goal(v);
      const from = v.status === "idle" ? inside(v.kind, v.slot) : v.pose;
      const via = v.status === "idle" ? [door(v.kind, v.slot, Math.PI / 2), ...plan.via] : plan.via;
      v.pose = from;
      v.segs = route(from, via, SPEED[v.kind]);
      v.dist = 0;
      v.delay = v.status === "idle" && v.kind === "SnowPlow" ? v.slot * ECHELON_DELAY : 0;
      v.status = "out";
      v.job = job.id;
    } else if (!job && v.status === "out") {
      v.segs = route(v.pose, [door(v.kind, v.slot, -Math.PI / 2), { ...inside(v.kind, v.slot), h: -Math.PI / 2 }], SPEED[v.kind]);
      v.dist = 0;
      v.delay = 0;
      v.status = "returning";
      v.job = null;
    }

    if (v.delay > 0) {
      v.delay = Math.max(0, v.delay - dt);
      continue;
    }
    drive(v, dt);
    if (v.segs.length === 0 && v.status === "out" && job) {
      const loop = job.goal(v).loop;
      if (loop) v.segs = route(v.pose, loop(v.pose), SPEED[v.kind]);
    }
  }
}

function drive(v: OpsVehicle, dt: number): void {
  let seg = v.segs[0];
  if (!seg) return;
  v.dist += seg.speed * dt;
  while (seg && v.dist >= seg.length) {
    const done = seg;
    v.segs.shift();
    seg = v.segs[0];
    v.dist = seg ? v.dist - done.length : 0;
    if (!seg) {
      v.pose = endPose(done, v.pose.h);
      if (v.status === "returning") {
        v.status = "idle";
        v.pose = inside(v.kind, v.slot);
      }
    }
  }
  if (seg) v.pose = poseOn(seg, v.dist, v.pose.h);
}
