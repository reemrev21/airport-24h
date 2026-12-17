import { gameMinutes } from "@/sim/clock";
import type { T } from "./lang";
import type { AircraftSnapshot, CommandType, Phase, Weather } from "@/sim/types";

export { clock, gameMinutes, simClock } from "@/sim/clock";

/** ATC phraseology for the command buttons. */
export const COMMAND_LABEL: Record<CommandType, string> = {
  CLEAR_TO_LAND: "CLEARED TO LAND",
  HOLD: "HOLD",
  GO_AROUND: "GO AROUND",
  ASSIGN_GATE: "GATE",
  HOLD_POSITION: "HOLD POSITION",
  RESUME_TAXI: "CONTINUE TAXI",
  PUSHBACK: "PUSHBACK",
  TAXI_TO_RUNWAY: "TAXI RWY",
  LINE_UP_AND_WAIT: "LINE UP AND WAIT",
  CLEARED_FOR_TAKEOFF: "CLEARED FOR TAKEOFF",
};

/** Mandatory (stop-type) instructions get the red sign style. */
export const STOP_COMMANDS: ReadonlySet<CommandType> = new Set(["HOLD", "GO_AROUND", "HOLD_POSITION"]);

/** A count or a score as `t`'s language writes numbers: 12,500 in English, 12.500 in Spanish. */
export function figure(t: T, n: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat(t.lang, { maximumFractionDigits }).format(n);
}

/** A share of a hundred as `t`'s language writes it: 85%, or 85 % in Spanish. */
export function percent(t: T, n: number): string {
  return new Intl.NumberFormat(t.lang, { style: "percent" }).format(n / 100);
}

/** Visibility as the tower reads it: "10km+", "4km", "600m". */
export function visibilityText(t: T, w: Weather): string {
  return w.visibility >= 10000 ? "10km+" : w.visibility >= 1000 ? `${figure(t, w.visibility / 1000, 1)}km` : `${w.visibility}m`;
}

/** Wind as direction and speed, "090° 12kt", or the word for a light one. */
export function windText(t: T, w: Weather): string {
  return w.windSpeed < 3 ? t("ui.weather.calm") : `${String(w.windFrom).padStart(3, "0")}° ${w.windSpeed}kt`;
}

/** Short weather line, e.g. "비 · 090° 12kt · 시정 4km" / "Rain · 090° 12kt · vis 4km". */
export function weatherLine(t: T, w: Weather): string {
  return t("ui.weather.line", { kind: t(`sim.weather.${w.kind}`), wind: windText(t, w), vis: visibilityText(t, w) });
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
