import { type Text, tx } from "@/i18n/text";
import { saves } from "./storage";

/** Endless-mode best run. */
export interface EndlessRecord {
  movements: number;
  /** Game minutes the run lasted. */
  minutes: number;
  score: number;
}

const KEY = "endless.best";
/** Where the record was kept before saves moved to IndexedDB. */
const LEGACY_KEY = "airport24h.endless.best";

function better(a: EndlessRecord, b: EndlessRecord): boolean {
  return a.movements !== b.movements ? a.movements > b.movements : a.score > b.score;
}

function valid(r: unknown): r is EndlessRecord {
  const x = r as EndlessRecord | null;
  return !!x && typeof x.movements === "number" && typeof x.minutes === "number" && typeof x.score === "number";
}

function legacy(): EndlessRecord | null {
  try {
    const raw = globalThis.localStorage?.getItem(LEGACY_KEY);
    const r: unknown = raw ? JSON.parse(raw) : null;
    return valid(r) ? r : null;
  } catch {
    return null;
  }
}

export async function loadBest(): Promise<EndlessRecord | null> {
  try {
    const r = await saves().get<EndlessRecord>(KEY);
    if (valid(r)) return r;
    // First run after the move: bring the old record over.
    const old = legacy();
    if (old) await saves().set(KEY, old);
    return old;
  } catch {
    return null;
  }
}

/** Saves the run if it beats the best; returns the best before it and whether this one replaced it. */
export async function submitRun(run: EndlessRecord): Promise<{ previous: EndlessRecord | null; isBest: boolean }> {
  const previous = await loadBest();
  const isBest = previous === null || better(run, previous);
  if (isBest) {
    try {
      await saves().set(KEY, run);
    } catch {
      // Storage full or blocked: the record just isn't kept.
    }
  }
  return { previous, isBest };
}

/** A duration in game minutes, e.g. "1시간 42분" / "1 h 42 min". */
export function hoursMinutes(minutes: number): Text {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? tx("ui.duration.hm", { h, m }) : tx("ui.duration.m", { m });
}
