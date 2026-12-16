/**
 * A career as a line of text, to carry from one browser to another: the saved profile,
 * packed so that it survives being pasted into a message. What comes back is a stranger's
 * text until proven otherwise, so every part of it is checked before it becomes a career.
 */
import { type CareerProfile, type CareerShift, isCareerProfile } from "@/sim/career";

const MARK = "A24H1.";
const GRADES = ["S", "A", "B", "C", "D"];

function isShift(v: unknown): v is CareerShift {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  const numbers = ["day", "startHour", "total", "movements", "incidents", "earned"];
  return (
    numbers.every((k) => Number.isFinite(s[k])) &&
    typeof s.weather === "string" &&
    typeof s.grade === "string" &&
    GRADES.includes(s.grade)
  );
}

export function encodeCareer(profile: CareerProfile): string {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  const packed = btoa(String.fromCharCode(...bytes));
  return MARK + packed.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The career a code holds; null if it is not one of ours, or has been cut short or altered. */
export function decodeCareer(code: string): CareerProfile | null {
  // Messengers wrap long lines and add spaces.
  const text = code.replace(/\s+/g, "");
  if (!text.startsWith(MARK)) return null;
  try {
    const packed = text.slice(MARK.length).replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
    const p: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!isCareerProfile(p)) return null;
    const whole = Number.isInteger(p.day) && Number.isFinite(p.seed) && Number.isFinite(p.funds) && p.funds >= 0;
    if (!whole || !p.history.every(isShift)) return null;
    // Only what a profile is made of: nothing else that rode along in the text.
    return {
      version: 1,
      seed: p.seed,
      day: p.day,
      funds: p.funds,
      facilities: [...new Set(p.facilities)],
      history: p.history.slice(-30).map((s) => ({
        day: s.day,
        startHour: s.startHour,
        weather: s.weather,
        grade: s.grade,
        total: s.total,
        movements: s.movements,
        incidents: s.incidents,
        earned: s.earned,
      })),
    };
  } catch {
    return null;
  }
}
