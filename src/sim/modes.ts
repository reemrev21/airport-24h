/**
 * Game modes (design doc §08). Each mode is a way of setting up the same
 * simulation plus a set of rules that judge how the session is going:
 *
 *   endless   traffic keeps building; the run ends after STRIKES incidents
 *   scenario  a fixed situation with goals to meet before the clock runs out
 *   sandbox   the player picks the hour, weather, traffic and events
 *   observe   the automatic controller runs the field; the player watches
 *   career    one shift a day; the grade pays for facilities (see career.ts)
 *   tutorial  one arrival and one departure, walked through step by step
 */
import type { ShiftPlan } from "./career";
import { CLOCK_FACTOR } from "./constants";
import type { RandomEventKind, SimulationOptions } from "./engine";
import { AIRLINES, APPROACH_DURATION, GROUND_ALLOWANCE, type ScheduledFlight, endlessRate, fleetFor, generateSchedule } from "./schedule";
import type {
  Evaluation,
  FacilityId,
  ModeId,
  SessionGoal,
  SessionResult,
  SessionStatus,
  Stats,
  WeatherKind,
} from "./types";

/** Sim seconds in one game minute. */
const GAME_MINUTE = 60 / CLOCK_FACTOR;

export type ScenarioId = "snow" | "mayday" | "fog" | "wind";

export interface SandboxSettings {
  /** Clock hour the day starts at, 0–23. */
  startHour: number;
  weather: WeatherKind;
  /** Let the weather change by itself. */
  weatherChanges: boolean;
  /** Random operational events (emergencies, closures, failures…). */
  events: boolean;
  /** Traffic multiplier on the daily curve. */
  density: number;
  /** Start with the automatic controller on. */
  autopilot: boolean;
}

export const DEFAULT_SANDBOX: SandboxSettings = {
  startHour: 6,
  weather: "CLEAR",
  weatherChanges: true,
  events: true,
  density: 1,
  autopilot: false,
};

export type GameSetup =
  | { mode: "endless"; seed: number }
  | { mode: "scenario"; seed: number; scenario: ScenarioId }
  | { mode: "sandbox"; seed: number; sandbox: SandboxSettings }
  | { mode: "observe"; seed: number; startHour: number }
  | { mode: "career"; seed: number; plan: ShiftPlan; facilities: FacilityId[] }
  | { mode: "tutorial"; seed: number };

/** A scripted event: fired at `at` (sim seconds), retried until it can happen. */
export interface ScriptedEvent {
  at: number;
  event?: RandomEventKind;
  weather?: WeatherKind;
}

type Goal =
  | { kind: "movements"; min: number }
  | { kind: "maxIncidents"; max: number }
  | { kind: "onTime"; min: number }
  | { kind: "emergencies"; min: number };

export interface ScenarioDef {
  id: ScenarioId;
  title: string;
  /** One line on the card. */
  brief: string;
  /** What happens and what to watch for. */
  detail: string;
  startHour: number;
  weather: WeatherKind;
  density: number;
  /** Game minutes. */
  duration: number;
  script: ScriptedEvent[];
  goals: Goal[];
}

export const SCENARIOS: readonly ScenarioDef[] = [
  {
    id: "snow",
    title: "폭설 속 첫 비행",
    brief: "새벽부터 눈이 그치지 않습니다.",
    detail:
      "눈이 쌓이면 활주로가 제설로 닫히고, 출발기는 모두 제빙을 거쳐야 합니다. 활주로가 열려 있는 동안 착륙과 이륙을 몰아서 처리하세요.",
    startHour: 5,
    weather: "SNOW",
    density: 1.3,
    duration: 150,
    script: [],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "mayday",
    title: "메이데이",
    brief: "오후 러시아워에 비상기 두 대가 들어옵니다.",
    detail:
      "연료 부족 항공기와 엔진 고장 항공기가 차례로 비상을 선언합니다. 제한 시간 안에 둘 다 내려야 합니다. 엔진 고장기는 활주로에 멈춰 소방대 점검을 받습니다.",
    startHour: 13,
    weather: "CLEAR",
    density: 1.2,
    duration: 120,
    script: [
      { at: 40, event: "FUEL_EMERGENCY" },
      { at: 330, event: "ENGINE_FAILURE" },
    ],
    goals: [
      { kind: "emergencies", min: 2 },
      { kind: "movements", min: 6 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "fog",
    title: "안개 속 퇴근길",
    brief: "저녁 피크에 시정 500m 아래.",
    detail:
      "저시정 절차로 지상 이동이 느려지고, 결심고도에서 활주로가 안 보이면 복행합니다. 줄어든 처리 능력으로 출발 정시율을 지켜내세요.",
    startHour: 17,
    weather: "FOG",
    density: 1.2,
    duration: 120,
    script: [],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "onTime", min: 0.7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
  {
    id: "wind",
    title: "바람이 돌아선다",
    brief: "오전 중 서풍 돌풍, 사용 활주로가 바뀝니다.",
    detail:
      "강풍으로 활주로 방향이 09에서 27로 바뀝니다. 전환하는 동안에는 활주로를 쓸 수 없고, 지상 흐름도 반대로 돕니다. 이어서 활주로 점검까지 겹칩니다.",
    startHour: 9,
    weather: "CLOUDY",
    density: 1.2,
    duration: 180,
    script: [
      { at: 200, event: "STRONG_WIND" },
      { at: 560, event: "RUNWAY_INSPECTION" },
    ],
    goals: [
      { kind: "movements", min: 7 },
      { kind: "maxIncidents", max: 1 },
    ],
  },
];

export const MODE_TITLE: Record<ModeId, string> = {
  tutorial: "튜토리얼",
  endless: "무한 관제",
  scenario: "시나리오",
  sandbox: "샌드박스",
  observe: "관찰",
  career: "커리어",
};

/** Incidents that end an endless run. */
export const STRIKES = 3;

export function scenarioById(id: ScenarioId): ScenarioDef {
  return SCENARIOS.find((s) => s.id === id)!;
}

export function incidents(st: Stats): number {
  return st.collisions + st.runwayIncursions + st.separationLosses + st.emergencyFailures;
}

/** Judges a session from the running stats. */
export interface SessionRules {
  mode: ModeId;
  title: string;
  endsAt: number | null;
  strikesMax: number | null;
  evaluate(stats: Stats, time: number): { goals: SessionGoal[]; result: SessionResult | null };
}

export interface Session {
  /** Includes the rules. */
  options: SimulationOptions;
  rules: SessionRules;
}

/** Simulation options for a setup, rules included. */
export function sessionOptions(setup: GameSetup): SimulationOptions {
  const { options, rules } = buildSession(setup);
  return { ...options, rules };
}

/** Turns a setup chosen on the menu into simulation options and rules. */
export function buildSession(setup: GameSetup): Session {
  const seed = setup.seed;
  switch (setup.mode) {
    case "endless":
      return {
        options: {
          seed,
          startHour: 6,
          schedule: generateSchedule(seed, 6, { hours: 96, rate: endlessRate }),
          randomEvents: true,
          weatherChanges: true,
        },
        rules: endlessRules(),
      };
    case "scenario": {
      const sc = scenarioById(setup.scenario);
      return {
        options: {
          seed,
          startHour: sc.startHour,
          schedule: generateSchedule(seed, sc.startHour, { density: sc.density }),
          weather: sc.weather,
          randomEvents: false,
          weatherChanges: false,
          script: sc.script,
        },
        rules: scenarioRules(sc),
      };
    }
    case "sandbox": {
      const sb = setup.sandbox;
      return {
        options: {
          seed,
          startHour: sb.startHour,
          schedule: generateSchedule(seed, sb.startHour, { density: sb.density, hours: 72 }),
          weather: sb.weather,
          randomEvents: sb.events,
          weatherChanges: sb.weatherChanges,
          autopilot: sb.autopilot,
        },
        rules: openRules("sandbox"),
      };
    }
    case "career": {
      const { plan, facilities } = setup;
      const heavyGate = facilities.includes("HEAVY_GATE");
      return {
        options: {
          // The plan fixes the day's traffic; the setup's seed only varies a restart.
          seed: setup.seed,
          startHour: plan.startHour,
          schedule: generateSchedule(plan.seed, plan.startHour, {
            density: plan.density,
            hours: Math.ceil(plan.minutes / 60) + 2,
            fleet: fleetFor({ growth: plan.growth, heavyGate }),
          }),
          weather: plan.weather,
          randomEvents: plan.events,
          weatherChanges: plan.events,
          facilities,
        },
        rules: careerRules(plan),
      };
    }
    case "tutorial":
      return {
        options: {
          seed,
          startHour: 10,
          schedule: tutorialSchedule(),
          weather: "CLEAR",
          randomEvents: false,
          weatherChanges: false,
        },
        rules: tutorialRules(),
      };
    case "observe":
      return {
        options: {
          seed,
          startHour: setup.startHour,
          schedule: generateSchedule(seed, setup.startHour, { hours: 72 }),
          randomEvents: true,
          weatherChanges: true,
          autopilot: true,
        },
        rules: openRules("observe"),
      };
  }
}

/** The tutorial's arrival: it enters the approach as the session starts. */
export const TUTORIAL_ARRIVAL = "T1";
/** The tutorial's departure: parked at G1, its turnaround just begun. */
export const TUTORIAL_DEPARTURE = "T2";

/** Two flights and nothing else, so the tutorial can't be crowded out. */
export function tutorialSchedule(): ScheduledFlight[] {
  const airline = AIRLINES.find((a) => a.code === "PGN") ?? AIRLINES[0]!;
  const sta = APPROACH_DURATION + 6;
  return [
    {
      id: TUTORIAL_DEPARTURE,
      type: "B737",
      airline,
      arrivalCallsign: `${airline.code}101`,
      departureCallsign: `${airline.code}102`,
      origin: "CJU",
      destination: "NRT",
      sta: null,
      // Turnaround (110 s) and the arrival's handling fit well before this.
      std: 480,
      spawnTime: 0,
      startGate: "G1",
      startProgress: 0,
    },
    {
      id: TUTORIAL_ARRIVAL,
      type: "A320",
      airline,
      arrivalCallsign: `${airline.code}215`,
      departureCallsign: `${airline.code}216`,
      origin: "KIX",
      destination: "FUK",
      sta,
      std: sta + 110 + GROUND_ALLOWANCE + 60,
      spawnTime: sta - APPROACH_DURATION,
    },
  ];
}

function tutorialRules(): SessionRules {
  return {
    mode: "tutorial",
    title: MODE_TITLE.tutorial,
    endsAt: null,
    strikesMax: null,
    evaluate(st) {
      if (st.collisions > 0) {
        return {
          goals: [],
          result: { outcome: "lost", title: "튜토리얼 중단", reason: "충돌 사고가 났습니다. 처음부터 다시 해 보세요." },
        };
      }
      if (st.arrivals >= 1 && st.departures >= 1) {
        return {
          goals: [],
          result: {
            outcome: "won",
            title: "튜토리얼 완료",
            reason:
              "착륙 허가, 게이트 배정, 푸시백, 지상 유도, 이륙 허가까지 관제의 한 바퀴를 마쳤습니다. 이제 무한 관제나 커리어에서 실제 교통량을 맡아 보세요.",
          },
        };
      }
      return { goals: [], result: null };
    },
  };
}

function openRules(mode: ModeId): SessionRules {
  return {
    mode,
    title: MODE_TITLE[mode],
    endsAt: null,
    strikesMax: null,
    evaluate: () => ({ goals: [], result: null }),
  };
}

function hm(simSeconds: number): string {
  const m = Math.floor(simSeconds / GAME_MINUTE);
  return `${Math.floor(m / 60)}시간 ${String(m % 60).padStart(2, "0")}분`;
}

function endlessRules(): SessionRules {
  return {
    mode: "endless",
    title: MODE_TITLE.endless,
    endsAt: null,
    strikesMax: STRIKES,
    evaluate(st, time) {
      const goals: SessionGoal[] = [
        { label: "운영 시간", value: hm(time), target: "", state: "open" },
        { label: "처리 편수", value: String(st.completedMovements), target: "", state: "open" },
      ];
      const n = incidents(st);
      if (st.collisions > 0 || n >= STRIKES) {
        return {
          goals,
          result: {
            outcome: "over",
            title: "관제 종료",
            reason:
              st.collisions > 0
                ? `충돌 사고로 공항이 폐쇄됐습니다. ${hm(time)} 동안 ${st.completedMovements}편을 처리했습니다.`
                : `사고·위반 ${STRIKES}회로 관제석에서 물러납니다. ${hm(time)} 동안 ${st.completedMovements}편을 처리했습니다.`,
          },
        };
      }
      return { goals, result: null };
    },
  };
}

function goalStatus(g: Goal, st: Stats, finished: boolean): SessionGoal {
  switch (g.kind) {
    case "movements": {
      const met = st.completedMovements >= g.min;
      return {
        label: "처리 편수",
        value: String(st.completedMovements),
        target: `${g.min}편 이상`,
        state: met ? "met" : finished ? "failed" : "open",
      };
    }
    case "maxIncidents": {
      const n = incidents(st);
      return {
        label: "사고·위반",
        value: `${n}회`,
        target: g.max === 0 ? "없이" : `${g.max}회 이하`,
        state: n > g.max ? "failed" : finished ? "met" : "open",
      };
    }
    case "onTime": {
      const done = st.completedMovements;
      const rate = done > 0 ? st.onTimeMovements / done : null;
      const met = rate !== null && rate >= g.min;
      return {
        label: "정시율",
        value: rate === null ? "–" : `${Math.round(rate * 100)}%`,
        target: `${Math.round(g.min * 100)}% 이상`,
        state: met ? (finished ? "met" : "open") : finished ? "failed" : "open",
      };
    }
    case "emergencies":
      return {
        label: "비상기 착륙",
        value: `${st.emergencyLandings}대`,
        target: `${g.min}대 제한 시간 내`,
        state: st.emergencyFailures > 0 ? "failed" : st.emergencyLandings >= g.min ? "met" : finished ? "failed" : "open",
      };
  }
}

function scenarioRules(sc: ScenarioDef): SessionRules {
  const endsAt = sc.duration * GAME_MINUTE;
  return {
    mode: "scenario",
    title: sc.title,
    endsAt,
    strikesMax: null,
    evaluate(st, time) {
      const finished = time >= endsAt;
      const goals = sc.goals.map((g) => goalStatus(g, st, finished));
      if (st.collisions > 0) {
        return { goals, result: { outcome: "lost", title: "시나리오 실패", reason: "충돌 사고가 났습니다." } };
      }
      const failed = goals.find((g) => g.state === "failed");
      if (failed && !finished) {
        return {
          goals,
          result: { outcome: "lost", title: "시나리오 실패", reason: `${failed.label} ${failed.value} — 목표 ${failed.target}.` },
        };
      }
      if (!finished) return { goals, result: null };
      if (failed) {
        const missed = goals.filter((g) => g.state === "failed").map((g) => `${g.label} ${g.value}(목표 ${g.target})`);
        return { goals, result: { outcome: "lost", title: "시나리오 실패", reason: `시간 종료. ${missed.join(", ")}.` } };
      }
      return { goals, result: { outcome: "won", title: "시나리오 성공", reason: `${sc.title} — 모든 목표를 달성했습니다.` } };
    },
  };
}

function careerRules(plan: ShiftPlan): SessionRules {
  const endsAt = plan.minutes * GAME_MINUTE;
  return {
    mode: "career",
    title: `${plan.day}일차 근무`,
    endsAt,
    strikesMax: null,
    evaluate(st, time) {
      const done = st.completedMovements;
      const n = incidents(st);
      const goals: SessionGoal[] = [
        { label: "처리 편수", value: `${done}편`, target: "", state: "open" },
        { label: "정시율", value: done > 0 ? `${Math.round((st.onTimeMovements / done) * 100)}%` : "–", target: "", state: "open" },
        { label: "사고·위반", value: `${n}회`, target: "", state: n > 0 ? "failed" : "open" },
      ];
      if (st.collisions > 0) {
        return {
          goals,
          result: { outcome: "lost", title: "근무 중단", reason: "충돌 사고로 공항이 폐쇄됐습니다. 오늘 보수는 없습니다." },
        };
      }
      if (time < endsAt) return { goals, result: null };
      return {
        goals,
        result: { outcome: "over", title: "근무 종료", reason: `${plan.day}일차 근무를 마쳤습니다. ${done}편을 처리했습니다.` },
      };
    },
  };
}

/** The session status the snapshot carries. */
export function sessionStatus(
  rules: SessionRules,
  autopilot: boolean,
  evaluated: { goals: SessionGoal[]; result: SessionResult | null },
  stats: Stats,
  evaluation: Evaluation | null = null,
): SessionStatus {
  return {
    mode: rules.mode,
    title: rules.title,
    autopilot,
    endsAt: rules.endsAt,
    goals: evaluated.goals,
    strikes: rules.strikesMax === null ? null : { used: Math.min(incidents(stats), rules.strikesMax), max: rules.strikesMax },
    result: evaluated.result,
    evaluation,
  };
}
