/**
 * Weather model: a seeded Markov chain over a handful of conditions, each with
 * an operational effect the controller has to plan around.
 *
 *   RAIN / STORM  wet runway — longer landing rollout, slower takeoff roll
 *   FOG           low-visibility procedures — slower taxi, missed approaches at minimums
 *   STORM         windshear on short final — go-arounds
 */
import type { Rng } from "./rng";
import type { Weather, WeatherKind } from "./types";

export const WEATHER_LABEL: Record<WeatherKind, string> = {
  CLEAR: "맑음",
  CLOUDY: "흐림",
  RAIN: "비",
  FOG: "안개",
  STORM: "뇌우",
};

const NEXT: Record<WeatherKind, ReadonlyArray<readonly [WeatherKind, number]>> = {
  CLEAR: [
    ["CLOUDY", 0.65],
    ["RAIN", 0.15],
    ["FOG", 0.2],
  ],
  CLOUDY: [
    ["CLEAR", 0.4],
    ["RAIN", 0.4],
    ["FOG", 0.1],
    ["STORM", 0.1],
  ],
  RAIN: [
    ["CLOUDY", 0.5],
    ["CLEAR", 0.2],
    ["STORM", 0.3],
  ],
  FOG: [
    ["CLEAR", 0.5],
    ["CLOUDY", 0.5],
  ],
  STORM: [
    ["RAIN", 0.7],
    ["CLOUDY", 0.3],
  ],
};

/** How long each condition lasts, sim seconds (×10 for game time). */
const DURATION: Record<WeatherKind, readonly [number, number]> = {
  CLEAR: [240, 480],
  CLOUDY: [180, 360],
  RAIN: [150, 300],
  FOG: [120, 240],
  STORM: [60, 120],
};

const VISIBILITY: Record<WeatherKind, readonly [number, number]> = {
  CLEAR: [10000, 10000],
  CLOUDY: [8000, 10000],
  RAIN: [3000, 6000],
  FOG: [200, 600],
  STORM: [1500, 3000],
};

const WIND: Record<WeatherKind, readonly [number, number]> = {
  CLEAR: [3, 10],
  CLOUDY: [5, 14],
  RAIN: [8, 18],
  FOG: [0, 4],
  STORM: [18, 32],
};

export function makeWeather(rng: Rng, kind: WeatherKind): Weather {
  const [v0, v1] = VISIBILITY[kind];
  const [w0, w1] = WIND[kind];
  return {
    kind,
    // Mostly westerlies, so runway 09 stays in use.
    windFrom: Math.round(rng.range(40, 140) / 10) * 10,
    windSpeed: Math.round(rng.range(w0, w1)),
    visibility: Math.round(rng.range(v0, v1) / 100) * 100,
  };
}

export function nextWeatherKind(rng: Rng, current: WeatherKind): WeatherKind {
  return rng.weighted(NEXT[current]);
}

export function weatherDuration(rng: Rng, kind: WeatherKind): number {
  const [a, b] = DURATION[kind];
  return rng.range(a, b);
}

/** Braking effectiveness on the landing rollout. */
export function brakingFactor(kind: WeatherKind): number {
  return kind === "STORM" ? 0.62 : kind === "RAIN" ? 0.7 : 1;
}

/** Takeoff acceleration factor (spray drag on a wet runway). */
export function takeoffFactor(kind: WeatherKind): number {
  return kind === "RAIN" || kind === "STORM" ? 0.9 : 1;
}

/** Taxi speed limit factor (low-visibility procedures). */
export function taxiFactor(kind: WeatherKind): number {
  return kind === "FOG" ? 0.55 : 1;
}

/**
 * Chance that an approach is abandoned close in, with the height it happens at
 * and the reason given on frequency.
 */
export function finalRisk(kind: WeatherKind): { chance: number; height: number; reason: string } | null {
  if (kind === "FOG") return { chance: 0.2, height: 60, reason: "결심고도에서 활주로 미확인" };
  if (kind === "STORM") return { chance: 0.3, height: 250, reason: "윈드시어 경보" };
  return null;
}

/** One-line operational note logged when the condition sets in. */
export function weatherNotice(w: Weather): string {
  switch (w.kind) {
    case "CLEAR":
      return `기상 변화: 맑음. 바람 ${pad3(w.windFrom)}° ${w.windSpeed}kt.`;
    case "CLOUDY":
      return `기상 변화: 흐림. 바람 ${pad3(w.windFrom)}° ${w.windSpeed}kt.`;
    case "RAIN":
      return `기상 변화: 비. 활주로가 젖어 착륙 활주 거리가 늘어납니다.`;
    case "FOG":
      return `기상 변화: 안개, 시정 ${w.visibility}m. 저시정 절차 — 지상 이동 속도 제한, 결심고도 복행 가능.`;
    case "STORM":
      return `기상 변화: 뇌우, 바람 ${pad3(w.windFrom)}° ${w.windSpeed}kt. 최종 접근 중 윈드시어 복행 가능.`;
  }
}

function pad3(n: number): string {
  return String(n).padStart(3, "0");
}
