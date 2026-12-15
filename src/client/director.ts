/**
 * Automatic camera director, for watching the field without touching it.
 *
 * Every few seconds it picks the most interesting aircraft (a landing beats a
 * takeoff beats a pushback beats a taxi) and a shot that suits what that
 * aircraft is doing: a spotter's camera beside the runway for touchdowns and
 * rotations, a chase or the tower's binoculars on final, a dolly alongside a
 * taxiing jet, a slow orbit round one being turned around at the gate. With
 * nothing going on it drifts over the whole field.
 *
 * Pure: the camera rig feeds it the snapshot and real time, and reads back
 * where to put the camera.
 *
 * Calm mode (the player prefers reduced motion) keeps the camera still: only
 * the fixed spotter and tower positions, which turn to follow but never travel,
 * and a still overview when neither suits.
 */
import { RUNWAY, RUNWAYS } from "@/sim/airport";
import type { AircraftSnapshot, Phase, RunwayId } from "@/sim/types";

export type ShotKind = "spotter" | "chase" | "tower" | "dolly" | "orbit" | "overview";

export interface Shot {
  kind: ShotKind;
  /** Aircraft the shot is about (null for the overview). */
  subject: string | null;
  /** Real time (s) the shot started and is planned to end. */
  start: number;
  until: number;
  /** Interest of the subject when the shot was chosen. */
  score: number;
  /** 0…1, varies the framing (side, orbit phase) from shot to shot. */
  seed: number;
  /** Fixed camera position for spotter shots, world [x, up, z]. */
  anchor: [number, number, number] | null;
  /** Calm mode: the overview stays put instead of drifting. */
  still?: boolean;
}

/** Shots whose camera stays in one place. */
const STILL_SHOTS: ReadonlySet<ShotKind> = new Set(["spotter", "tower"]);

/** Shortest a shot is held before something better may cut in, seconds. */
export const MIN_HOLD = 6;
/** Planned shot length range, seconds. */
const LENGTH: [number, number] = [9, 16];
/** A candidate this much more interesting than the subject cuts the shot short. */
const CUT_IN_MARGIN = 3;

/** How worth watching an aircraft is right now; 0 means not at all. */
export function interest(a: AircraftSnapshot): number {
  const base = PHASE_INTEREST[a.phase] ?? 0;
  if (base === 0) return 0;
  let s = base;
  // An arrival is only worth the cut once it is close in.
  if (a.phase === "FINAL") s = a.alt < 250 ? 9 : 5;
  if (a.phase === "CLIMB" && a.alt > 500) s = 2;
  if (a.emergency) s += 4;
  return s;
}

const PHASE_INTEREST: Partial<Record<Phase, number>> = {
  LANDING: 10,
  TAKEOFF_ROLL: 10,
  FINAL: 5,
  GO_AROUND: 8,
  LINE_UP: 7,
  CLIMB: 6,
  PUSHBACK: 6,
  TAXI_IN: 4,
  TAXI_OUT: 4,
  HOLD_SHORT: 3,
  TURNAROUND: 3,
  AWAITING_GATE: 2,
  APPROACH: 1,
};

/** The shots that suit this aircraft now, best first. */
function shotsFor(a: AircraftSnapshot, runway: RunwayId): ShotKind[] {
  const kinds = shotsForPhase(a, runway);
  // Binoculars only help for what is near the tower and low: anything else is a speck.
  return towerCanSee(a) ? kinds : kinds.filter((k) => k !== "tower");
}

/** Within binocular range of the tower: close by and low. */
function towerCanSee(a: AircraftSnapshot): boolean {
  return a.alt < 250 && Math.hypot(a.x - TOWER_CAB[0], -a.y - TOWER_CAB[2]) < 3200;
}

function shotsForPhase(a: AircraftSnapshot, runway: RunwayId): ShotKind[] {
  switch (a.phase) {
    case "FINAL":
      return a.alt < 250 && nearTouchdown(a, runway) ? ["spotter", "chase", "tower"] : ["chase", "tower"];
    case "LANDING":
      return ["spotter", "chase", "tower"];
    case "LINE_UP":
    case "TAKEOFF_ROLL":
      return ["spotter", "chase", "tower"];
    case "GO_AROUND":
    case "CLIMB":
    case "APPROACH":
      return ["chase", "tower"];
    // From the tower the apron and taxiways sit behind the terminal roof: ground shots only.
    case "PUSHBACK":
    case "TURNAROUND":
    case "AWAITING_GATE":
      return ["orbit", "chase"];
    default:
      return ["dolly", "chase"];
  }
}

/** Arrival close enough that a spotter at the touchdown zone will see it land within the shot. */
function nearTouchdown(a: AircraftSnapshot, runway: RunwayId): boolean {
  const dir = RUNWAYS[runway].dir;
  const tdz = touchdownX(runway);
  const toGo = (tdz - a.x) * dir;
  return toGo > -200 && toGo < 2200;
}

function touchdownX(runway: RunwayId): number {
  return RUNWAYS[runway].dir === 1 ? RUNWAY.touchdownX : -RUNWAY.touchdownX;
}

/**
 * Where a spotter stands for this aircraft: just past the touchdown zone for
 * landings, abeam the rotation point for takeoffs. Always on the south side,
 * looking back at the terminal.
 */
export function spotterAnchor(a: AircraftSnapshot, runway: RunwayId): [number, number, number] {
  const dir = RUNWAYS[runway].dir;
  const arriving = a.phase === "FINAL" || a.phase === "LANDING";
  const start = dir === 1 ? RUNWAY.thresholdX : RUNWAY.endX;
  const x = arriving ? touchdownX(runway) + dir * 320 : start + dir * 1150;
  // World is [x, up, -y]; south of the centreline is +z.
  return [x, 2.5, 140];
}

/** Should the current shot end now? */
export function shouldCut(shot: Shot, aircraft: AircraftSnapshot[], now: number): boolean {
  const held = now - shot.start;
  if (shot.subject !== null) {
    const a = aircraft.find((x) => x.id === shot.subject);
    if (!a || a.phase === "DEPARTED" || a.phase === "CRASHED") return true;
    // The spotter has seen it go by.
    if (shot.kind === "spotter" && shot.anchor && held > MIN_HOLD) {
      const dx = a.x - shot.anchor[0];
      const away = Math.sign(dx) === Math.sign(Math.cos(a.heading)) && Math.abs(dx) > 900;
      if (away) return true;
    }
  }
  if (held < MIN_HOLD) return false;
  if (now >= shot.until) return true;
  const best = Math.max(0, ...aircraft.filter((a) => a.id !== shot.subject).map(interest));
  return best >= shot.score + CUT_IN_MARGIN;
}

/**
 * The next shot. Prefers a different aircraft from the last one, and never the
 * same kind of shot twice running when there is a choice.
 */
export function nextShot(
  prev: Shot | null,
  aircraft: AircraftSnapshot[],
  runway: RunwayId,
  now: number,
  random: () => number,
  calm = false,
): Shot {
  const ranked = aircraft
    .map((a) => ({ a, s: interest(a) - (prev && a.id === prev.subject ? 2.5 : 0) }))
    .filter((c) => c.s > 0)
    .sort((p, q) => q.s - p.s);
  const length = LENGTH[0] + random() * (LENGTH[1] - LENGTH[0]);
  const seed = random();

  const overview = (): Shot => ({
    kind: "overview",
    subject: null,
    start: now,
    until: now + length * 1.4,
    score: 0,
    seed,
    anchor: null,
    ...(calm ? { still: true } : {}),
  });
  // Calm: the most interesting aircraft that a still camera can show.
  const pick = calm ? ranked.find((c) => shotsFor(c.a, runway).some((k) => STILL_SHOTS.has(k))) : ranked[0];
  if (!pick) return overview();
  const { a } = pick;
  const options = shotsFor(a, runway).filter(
    (k) => !(prev && k === prev.kind && prev.subject === a.id) && (!calm || STILL_SHOTS.has(k)),
  );
  if (calm && options.length === 0) return overview();
  // Mostly the best shot for the moment, sometimes the second, for variety.
  let kind = options[0] ?? "chase";
  if (options.length > 1 && (kind === prev?.kind || random() < 0.3)) kind = options[1]!;
  return {
    kind,
    subject: a.id,
    start: now,
    until: now + length,
    score: interest(a),
    seed,
    anchor: kind === "spotter" ? spotterAnchor(a, runway) : null,
  };
}

/** Camera placement for one frame of a shot. Positions are world [x, up, z]. */
export interface Framing {
  position: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** Ease the camera toward position (moving shots) instead of placing it exactly. */
  smooth: boolean;
}

export interface SubjectPose {
  x: number;
  y: number;
  alt: number;
  heading: number;
  /** Aircraft length, m. */
  length: number;
}

/** Centre of the field the overview circles. */
const FIELD_CENTRE: [number, number] = [-60, -230];
/** Tower cab eye point (cab centre), world [x, up, z]. */
export const TOWER_CAB: [number, number, number] = [650, 62, -520];
/** The director's tower camera stands this far out from the cab centre, past the glass and its frames. */
export const TOWER_OUTSIDE = 12;

const DEG = 180 / Math.PI;

/** Field of view that keeps `half` metres either side of a point `d` away in frame. */
function fovFor(half: number, d: number, min: number, max: number): number {
  const f = 2 * Math.atan(half / Math.max(d, 1)) * DEG;
  return Math.min(max, Math.max(min, f));
}

/**
 * Where the camera goes for this shot at real time `now`. `pose` is the
 * subject's interpolated pose (ignored for the overview).
 */
export function framing(shot: Shot, pose: SubjectPose | null, now: number): Framing {
  const t = now - shot.start;
  if (shot.kind === "overview" || !pose) {
    const angle = shot.seed * Math.PI * 2 + (shot.still ? 0 : t * 0.012);
    const [cx, cz] = FIELD_CENTRE;
    return {
      position: [cx + Math.cos(angle) * 1500, 420, cz + Math.sin(angle) * 1500],
      look: [cx, 0, cz],
      fov: 45,
      smooth: false,
    };
  }

  const L = pose.length;
  const at: [number, number, number] = [pose.x, pose.alt + L * 0.12, -pose.y];
  const fx = Math.cos(pose.heading);
  const fz = -Math.sin(pose.heading);

  switch (shot.kind) {
    case "spotter": {
      const p = shot.anchor ?? [at[0], 2.5, at[2] + 140];
      const d = Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
      // A long lens that keeps the jet about the same size as it closes in.
      return { position: p, look: at, fov: fovFor(L * 0.9, d, 4, 55), smooth: false };
    }
    case "tower": {
      const [tx, ty, tz] = TOWER_CAB;
      const h = Math.hypot(at[0] - tx, at[2] - tz) || 1;
      const p: [number, number, number] = [tx + ((at[0] - tx) / h) * TOWER_OUTSIDE, ty, tz + ((at[2] - tz) / h) * TOWER_OUTSIDE];
      const d = Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
      return { position: p, look: at, fov: fovFor(L * 1.8 + pose.alt * 0.3, d, 2.5, 50), smooth: false };
    }
    case "chase": {
      const back = L * 2.4;
      return {
        position: [at[0] - fx * back, at[1] + L * 0.55, at[2] - fz * back],
        look: [at[0] + fx * L, at[1], at[2] + fz * L],
        fov: 55,
        smooth: true,
      };
    }
    case "dolly": {
      // Alongside, a little ahead of the wing, at about cockpit height.
      const side = shot.seed < 0.5 ? 1 : -1;
      const sx = -fz * side;
      const sz = fx * side;
      const off = L * 1.5;
      return {
        position: [at[0] + sx * off + fx * L * 0.35, Math.max(2, at[1] + L * 0.1), at[2] + sz * off + fz * L * 0.35],
        look: [at[0] + fx * L * 0.15, at[1], at[2] + fz * L * 0.15],
        fov: 50,
        smooth: true,
      };
    }
    case "orbit": {
      const angle = shot.seed * Math.PI * 2 + t * 0.07;
      const r = L * 2.1;
      return {
        position: [at[0] + Math.cos(angle) * r, at[1] + L * 0.45, at[2] + Math.sin(angle) * r],
        look: at,
        fov: 50,
        smooth: true,
      };
    }
  }
}
