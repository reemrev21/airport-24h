/**
 * Career mode (design doc §08): from a small regional field to an
 * international airport. Each day is one shift; the shift's grade earns
 * funds, and funds buy facilities that change the airport — more gates, a
 * code F stand for the A380, faster exits, low-visibility and snow equipment.
 *
 * Everything here is pure: the profile is stored by the client.
 */
import { Rng } from "./rng";
import type { Evaluation, FacilityId, Grade, Stats, WeatherKind } from "./types";

export interface FacilityDef {
  id: FacilityId;
  name: string;
  /** What it changes, in one line. */
  effect: string;
  cost: number;
  /** Has to be built first. */
  requires?: FacilityId;
}

/** In the order the shop lists them: cheapest first. */
export const FACILITIES: readonly FacilityDef[] = [
  { id: "GROUND_CREW", name: "지상 조업 인력 증원", effect: "지상 조업 시간 20% 단축", cost: 1500 },
  { id: "SNOW_FLEET", name: "제설·제빙 장비", effect: "활주로 제설과 제빙 시간 절반", cost: 1800 },
  { id: "RAPID_EXITS", name: "고속 탈출 유도로", effect: "착륙기가 더 빨리 활주로를 비움", cost: 2000 },
  { id: "CAT3", name: "CAT III 계기착륙시설", effect: "안개·눈 속 복행 확률 75% 감소", cost: 2500 },
  { id: "EXTRA_GATES", name: "터미널 확장", effect: "게이트 G5·G6 추가, 주기장 여유", cost: 3500 },
  {
    id: "HEAVY_GATE",
    name: "대형기 전용 게이트",
    effect: "G2를 코드 F로 개조, A380 취항",
    cost: 3000,
    requires: "EXTRA_GATES",
  },
];

export function facilityById(id: FacilityId): FacilityDef {
  return FACILITIES.find((f) => f.id === id)!;
}

/** One finished shift, as the career history keeps it. */
export interface CareerShift {
  day: number;
  startHour: number;
  weather: WeatherKind;
  grade: Grade;
  total: number;
  movements: number;
  incidents: number;
  earned: number;
}

export interface CareerProfile {
  version: 1;
  /** Base seed: each day's traffic and weather follow from it. */
  seed: number;
  /** The next shift to work, from 1. */
  day: number;
  funds: number;
  facilities: FacilityId[];
  /** Most recent last. */
  history: CareerShift[];
}

/** Shifts kept in the history. */
const HISTORY = 30;

export function newCareer(seed: number): CareerProfile {
  return { version: 1, seed, day: 1, funds: 0, facilities: [], history: [] };
}

/** Accepts only what a stored profile could have been; anything else is a fresh start. */
export function isCareerProfile(v: unknown): v is CareerProfile {
  if (!v || typeof v !== "object") return false;
  const p = v as Partial<CareerProfile>;
  return (
    p.version === 1 &&
    typeof p.seed === "number" &&
    typeof p.day === "number" &&
    p.day >= 1 &&
    typeof p.funds === "number" &&
    Array.isArray(p.facilities) &&
    p.facilities.every((f) => FACILITIES.some((d) => d.id === f)) &&
    Array.isArray(p.history)
  );
}

export interface AirportRank {
  tier: 1 | 2 | 3;
  name: string;
}

export function airportRank(facilities: readonly FacilityId[]): AirportRank {
  const has = (id: FacilityId) => facilities.includes(id);
  if (has("EXTRA_GATES") && has("HEAVY_GATE")) return { tier: 3, name: "국제공항" };
  if (facilities.length >= 2 || has("EXTRA_GATES")) return { tier: 2, name: "지역 거점공항" };
  return { tier: 1, name: "지방 공항" };
}

/** A shift's conditions: deterministic from the career seed and the day. */
export interface ShiftPlan {
  day: number;
  /** Seed of this shift's traffic. */
  seed: number;
  startHour: number;
  weather: WeatherKind;
  /** Traffic multiplier on the daily curve. */
  density: number;
  /** Game minutes. */
  minutes: number;
  /** Random operational events (from day 2). */
  events: boolean;
  /** 0–1: how far the traffic mix has grown towards wide-bodies. */
  growth: number;
}

/** Shift start hours, rotating through the day. */
const SHIFT_HOURS = [7, 12, 17, 9, 15, 19, 6, 13];

/** Game minutes in one shift. */
export const SHIFT_MINUTES = 120;

function shiftWeather(rng: Rng, day: number): WeatherKind {
  if (day === 1) return "CLEAR";
  // Harder weather turns up more often as the career goes on.
  const rough = Math.min(1, (day - 2) / 8);
  return rng.weighted<WeatherKind>([
    ["CLEAR", 5],
    ["CLOUDY", 3],
    ["RAIN", 2],
    ["FOG", 0.4 + 1.6 * rough],
    ["SNOW", 0.3 + 1.2 * rough],
    ["STORM", 0.2 + 0.8 * rough],
  ]);
}

export function planShift(profile: CareerProfile): ShiftPlan {
  const day = profile.day;
  const seed = (profile.seed + day * 7919) >>> 0;
  const rng = new Rng(seed ^ 0x2545f491);
  return {
    day,
    seed,
    startHour: SHIFT_HOURS[(day - 1) % SHIFT_HOURS.length]!,
    weather: shiftWeather(rng, day),
    // Busier every day, up to what one runway can take.
    density: Math.round(Math.min(1.4, 0.85 + 0.06 * (day - 1)) * 100) / 100,
    minutes: SHIFT_MINUTES,
    events: day >= 2,
    growth: Math.min(1, (day - 1) / 10),
  };
}

/** Funds for a shift by grade, before per-movement pay and fines. */
export const GRADE_PAY: Record<Grade, number> = { S: 1400, A: 1000, B: 700, C: 450, D: 200 };
const PER_MOVEMENT = 25;
const INCIDENT_FINE = 150;

export interface ShiftPay {
  base: number;
  movements: number;
  fines: number;
  total: number;
}

export function shiftPay(evaluation: Evaluation, stats: Stats): ShiftPay {
  // A collision closes the airport: nothing is paid for that day.
  if (stats.collisions > 0) return { base: 0, movements: 0, fines: 0, total: 0 };
  // A shift that handled nothing earns no grade pay: waiting out the clock is not a living.
  const base = stats.completedMovements > 0 ? GRADE_PAY[evaluation.grade] : 0;
  const movements = stats.completedMovements * PER_MOVEMENT;
  const fines = (stats.runwayIncursions + stats.separationLosses + stats.emergencyFailures) * INCIDENT_FINE;
  return { base, movements, fines, total: Math.max(0, base + movements - fines) };
}

/** The profile after a shift: paid, one day on, the shift in the history. */
export function settleShift(
  profile: CareerProfile,
  plan: ShiftPlan,
  evaluation: Evaluation,
  stats: Stats,
): { profile: CareerProfile; shift: CareerShift; pay: ShiftPay } {
  const pay = shiftPay(evaluation, stats);
  const shift: CareerShift = {
    day: plan.day,
    startHour: plan.startHour,
    weather: plan.weather,
    grade: evaluation.grade,
    total: evaluation.total,
    movements: stats.completedMovements,
    incidents: stats.collisions + stats.runwayIncursions + stats.separationLosses + stats.emergencyFailures,
    earned: pay.total,
  };
  return {
    profile: {
      ...profile,
      day: plan.day + 1,
      funds: profile.funds + pay.total,
      history: [...profile.history, shift].slice(-HISTORY),
    },
    shift,
    pay,
  };
}

/** Why a facility can't be bought yet, or null if it can. */
export function cannotBuy(profile: CareerProfile, id: FacilityId): string | null {
  const def = facilityById(id);
  if (profile.facilities.includes(id)) return "완공";
  if (def.requires && !profile.facilities.includes(def.requires)) return `${facilityById(def.requires).name} 필요`;
  if (profile.funds < def.cost) return "예산 부족";
  return null;
}

export function buyFacility(profile: CareerProfile, id: FacilityId): CareerProfile {
  if (cannotBuy(profile, id) !== null) return profile;
  return {
    ...profile,
    funds: profile.funds - facilityById(id).cost,
    facilities: [...profile.facilities, id],
  };
}
