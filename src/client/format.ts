import { gameMinutes } from "@/sim/clock";
import { WEATHER_LABEL } from "@/sim/weather";
import type { AircraftSnapshot, CommandType, Phase, Weather } from "@/sim/types";

export { clock, gameMinutes, simClock } from "@/sim/clock";

export const PHASE_LABEL: Record<Phase, string> = {
  APPROACH: "접근",
  HOLDING: "체공 대기",
  FINAL: "최종 접근",
  GO_AROUND: "복행",
  LANDING: "착륙 활주",
  TAXI_IN: "지상 이동",
  AWAITING_GATE: "게이트 대기",
  TURNAROUND: "지상 조업",
  READY: "출발 준비",
  PUSHBACK: "푸시백",
  AWAITING_TAXI: "이동 허가 대기",
  TAXI_OUT: "활주로로 이동",
  HOLD_SHORT: "정지선 대기",
  LINE_UP: "활주로 진입",
  TAKEOFF_ROLL: "이륙 활주",
  CLIMB: "상승",
  DEPARTED: "출발",
  CRASHED: "사고",
};

/** ATC phraseology for the command buttons. */
export const COMMAND_LABEL: Record<CommandType, string> = {
  CLEAR_TO_LAND: "CLEARED TO LAND",
  HOLD: "HOLD",
  GO_AROUND: "GO AROUND",
  ASSIGN_GATE: "GATE",
  HOLD_POSITION: "HOLD POSITION",
  RESUME_TAXI: "CONTINUE TAXI",
  PUSHBACK: "PUSHBACK",
  TAXI_TO_RUNWAY: "TAXI RWY 09",
  LINE_UP_AND_WAIT: "LINE UP AND WAIT",
  CLEARED_FOR_TAKEOFF: "CLEARED FOR TAKEOFF",
};

/** Mandatory (stop-type) instructions get the red sign style. */
export const STOP_COMMANDS: ReadonlySet<CommandType> = new Set(["HOLD", "GO_AROUND", "HOLD_POSITION"]);

/** Short weather line, e.g. "비 · 090° 12kt · 시정 4km". */
export function weatherLine(w: Weather): string {
  const vis = w.visibility >= 10000 ? "10km+" : w.visibility >= 1000 ? `${(w.visibility / 1000).toFixed(1).replace(/\.0$/, "")}km` : `${w.visibility}m`;
  const wind = w.windSpeed < 3 ? "바람 약함" : `${String(w.windFrom).padStart(3, "0")}° ${w.windSpeed}kt`;
  return `${WEATHER_LABEL[w.kind]} · ${wind} · 시정 ${vis}`;
}

export const M_TO_FT = 3.28084;
export const MS_TO_KT = 1.94384;

export function isArrivalSide(phase: Phase): boolean {
  return ["APPROACH", "HOLDING", "FINAL", "GO_AROUND", "LANDING", "TAXI_IN", "AWAITING_GATE"].includes(phase);
}

/**
 * Delay in game minutes against the schedule: arrivals at touchdown, departures
 * at off-block. Before the event happens, counts up from the scheduled time.
 */
export function flightDelay(a: AircraftSnapshot, now: number): number | null {
  if (isArrivalSide(a.phase)) {
    if (a.flight.sta === null) return null;
    return gameMinutes((a.flight.ata ?? now) - a.flight.sta);
  }
  return gameMinutes((a.flight.offBlock ?? now) - a.flight.std);
}
