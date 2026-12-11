import {
  type CareerProfile,
  type CareerShift,
  type ShiftPay,
  type ShiftPlan,
  isCareerProfile,
  newCareer,
  settleShift,
} from "@/sim/career";
import type { Evaluation, Stats } from "@/sim/types";
import { saves } from "./storage";

const KEY = "career";

/** Writes in flight: a load waits for them, so it never reads a career that is about to change. */
let pending: Promise<unknown> = Promise.resolve();

/** The saved career, or a new one if there is none (or it can't be read). */
export async function loadCareer(seed: number): Promise<CareerProfile> {
  try {
    await pending;
    const p = await saves().get<unknown>(KEY);
    if (isCareerProfile(p)) return p;
  } catch {
    // Fall through to a fresh career.
  }
  return newCareer(seed);
}

export function saveCareer(profile: CareerProfile): Promise<void> {
  const write = pending.then(() => saves().set(KEY, profile)).catch(() => {
    // Not kept; the next load starts over.
  });
  pending = write;
  return write;
}

export async function resetCareer(seed: number): Promise<CareerProfile> {
  const fresh = newCareer(seed);
  await saveCareer(fresh);
  return fresh;
}

/**
 * Pays out a finished shift into the saved career. A shift is paid once:
 * if the saved career has already moved past its day (or there is none),
 * nothing changes and the answer is null.
 */
export function settleSaved(
  plan: ShiftPlan,
  evaluation: Evaluation,
  stats: Stats,
): Promise<{ profile: CareerProfile; shift: CareerShift; pay: ShiftPay } | null> {
  const job = pending.then(async () => {
    const saved = await saves().get<unknown>(KEY);
    if (!isCareerProfile(saved) || saved.day !== plan.day) return null;
    const settled = settleShift(saved, plan, evaluation, stats);
    await saves().set(KEY, settled.profile);
    return settled;
  });
  pending = job.catch(() => undefined);
  return job.catch(() => null);
}
