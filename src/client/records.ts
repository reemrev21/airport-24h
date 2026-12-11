/** Endless-mode best run, kept in the browser. */
export interface EndlessRecord {
  movements: number;
  /** Game minutes the run lasted. */
  minutes: number;
  score: number;
}

const KEY = "airport24h.endless.best";

function better(a: EndlessRecord, b: EndlessRecord): boolean {
  return a.movements !== b.movements ? a.movements > b.movements : a.score > b.score;
}

export function loadBest(): EndlessRecord | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as EndlessRecord;
    return typeof r.movements === "number" && typeof r.minutes === "number" && typeof r.score === "number" ? r : null;
  } catch {
    return null;
  }
}

/** Saves the run if it beats the best; returns the best before it and whether this one replaced it. */
export function submitRun(run: EndlessRecord): { previous: EndlessRecord | null; isBest: boolean } {
  const previous = loadBest();
  const isBest = previous === null || better(run, previous);
  if (isBest) {
    try {
      localStorage.setItem(KEY, JSON.stringify(run));
    } catch {
      // Storage full or blocked: the record just isn't kept.
    }
  }
  return { previous, isBest };
}

export function hoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}
