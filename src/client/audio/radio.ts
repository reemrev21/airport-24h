/**
 * Radio phraseology: what the controller and pilots say on frequency.
 *
 * Pure functions plus a small stateful director that turns command
 * acknowledgements and snapshot-to-snapshot changes into transmissions. The
 * audio engine only voices what it is handed.
 */
import type { AircraftSnapshot, Command, RunwayId, SimSnapshot, Weather } from "@/sim/types";

export type Speaker = "atc" | "pilot";

export interface Transmission {
  speaker: Speaker;
  text: string;
  /** Pilot voice is chosen from this, so one aircraft keeps one voice. */
  callsign: string;
  /** Higher survives a crowded frequency. */
  priority: number;
}

/** ICAO pronunciation of digits. */
const DIGITS = ["zero", "one", "two", "tree", "four", "fife", "six", "seven", "eight", "niner"] as const;

/** Radio telephony designators of the fictional carriers. */
const TELEPHONY: Record<string, string> = {
  AXR: "Aerix",
  KST: "Kestrel",
  NMB: "Nimbus",
  SLR: "Solaria",
  PGN: "Penguin",
};

const NATO: Record<string, string> = {
  A: "alfa", B: "bravo", C: "charlie", D: "delta", E: "echo", F: "foxtrot", G: "golf", H: "hotel",
  I: "india", J: "juliett", K: "kilo", L: "lima", M: "mike", N: "november", O: "oscar", P: "papa",
  Q: "quebec", R: "romeo", S: "sierra", T: "tango", U: "uniform", V: "victor", W: "whiskey",
  X: "x-ray", Y: "yankee", Z: "zulu",
};

/** "0927" → "zero niner two seven". */
export function digits(s: string): string {
  return [...s].map((c) => DIGITS[Number(c)] ?? c).join(" ");
}

/** "SLR1509" → "Solaria one fife zero niner". */
export function spokenCallsign(callsign: string): string {
  const m = /^([A-Z]+)(\d+)$/.exec(callsign);
  if (!m) return callsign;
  const prefix = m[1]!;
  const name = TELEPHONY[prefix] ?? [...prefix].map((c) => NATO[c] ?? c).join(" ");
  return `${name} ${digits(m[2]!)}`;
}

export function spokenRunway(runway: RunwayId): string {
  return `runway ${digits(runway)}`;
}

/** "wind two eight zero degrees, three two knots". Calm below 3 kt. */
export function spokenWind(w: Weather): string {
  const speed = Math.round(w.windSpeed);
  if (speed < 3) return "wind calm";
  const dir = ((Math.round(w.windFrom / 10) * 10 + 359) % 360) + 1;
  return `wind ${digits(String(dir).padStart(3, "0"))} degrees, ${digits(String(speed))} knots`;
}

/** Controller instruction and pilot readback for an accepted command. */
export function commandExchange(
  command: Command,
  ac: Pick<AircraftSnapshot, "callsign">,
  ctx: { runway: RunwayId; weather: Weather },
): [Transmission, Transmission] {
  const cs = spokenCallsign(ac.callsign);
  const rw = spokenRunway(ctx.runway);
  const wind = spokenWind(ctx.weather);
  let atc: string;
  let pilot: string;
  switch (command.type) {
    case "CLEAR_TO_LAND":
      atc = `${cs}, ${wind}, ${rw}, cleared to land.`;
      pilot = `Cleared to land ${rw}, ${cs}.`;
      break;
    case "HOLD":
      atc = `${cs}, hold as published, expect further clearance.`;
      pilot = `Holding as published, ${cs}.`;
      break;
    case "GO_AROUND":
      atc = `${cs}, go around, I say again, go around.`;
      pilot = `Going around, ${cs}.`;
      break;
    case "ASSIGN_GATE": {
      const gate = `gate ${digits(command.gate.slice(1))}`;
      atc = `${cs}, expect ${gate}.`;
      pilot = `${gate[0]!.toUpperCase()}${gate.slice(1)}, ${cs}.`;
      break;
    }
    case "HOLD_POSITION":
      atc = `${cs}, hold position.`;
      pilot = `Holding position, ${cs}.`;
      break;
    case "RESUME_TAXI":
      atc = `${cs}, continue taxi.`;
      pilot = `Continue taxi, ${cs}.`;
      break;
    case "PUSHBACK":
      atc = `${cs}, push back and start up approved.`;
      pilot = `Push and start approved, ${cs}.`;
      break;
    case "TAXI_TO_RUNWAY":
      atc = `${cs}, taxi to holding point ${rw} via alfa.`;
      pilot = `Taxi holding point ${rw} via alfa, ${cs}.`;
      break;
    case "LINE_UP_AND_WAIT":
      atc = `${cs}, ${rw}, line up and wait.`;
      pilot = `Lining up and waiting ${rw}, ${cs}.`;
      break;
    case "CLEARED_FOR_TAKEOFF":
      atc = `${cs}, ${wind}, ${rw}, cleared for takeoff.`;
      pilot = `Cleared for takeoff ${rw}, ${cs}.`;
      break;
  }
  return [
    { speaker: "atc", text: atc, callsign: ac.callsign, priority: 3 },
    { speaker: "pilot", text: pilot, callsign: ac.callsign, priority: 3 },
  ];
}

/** Phases that follow directly from a controller instruction: no unprompted call for these. */
const COMMANDED: Partial<Record<Command["type"], AircraftSnapshot["phase"]>> = {
  HOLD: "HOLDING",
  GO_AROUND: "GO_AROUND",
};

/** How long a command explains the phase change it causes, sim seconds. */
const COMMAND_MEMORY = 30;

/**
 * Turns what happens on the field into radio calls. Feed it every snapshot
 * and every accepted command; it returns the transmissions to queue.
 */
export class RadioDirector {
  private prev: SimSnapshot | null = null;
  private commanded = new Map<string, { type: Command["type"]; time: number }>();

  command(command: Command, snapshot: SimSnapshot | null): Transmission[] {
    const ac = snapshot?.aircraft.find((a) => a.id === command.aircraftId);
    if (!snapshot || !ac) return [];
    this.commanded.set(ac.id, { type: command.type, time: snapshot.time });
    return commandExchange(command, ac, snapshot);
  }

  /** Unprompted calls since the previous snapshot, one group per exchange. */
  observe(next: SimSnapshot): Transmission[][] {
    const prev = this.prev;
    this.prev = next;
    // First snapshot, or a restart: nothing to compare against.
    if (!prev || next.time < prev.time) return [];
    const out: Transmission[][] = [];
    const before = new Map(prev.aircraft.map((a) => [a.id, a]));
    const after = new Set<string>();
    for (const ac of next.aircraft) {
      after.add(ac.id);
      const old = before.get(ac.id);
      const t = old ? this.unprompted(old, ac, next) : arrivalCall(ac);
      if (t) out.push([t]);
    }
    for (const old of prev.aircraft) {
      if (!after.has(old.id) && old.phase === "CLIMB") out.push(handoff(old));
      if (!after.has(old.id)) this.commanded.delete(old.id);
    }
    return out;
  }

  private unprompted(old: AircraftSnapshot, ac: AircraftSnapshot, s: SimSnapshot): Transmission | null {
    const cs = spokenCallsign(ac.callsign);
    const pilot = (text: string, priority = 1): Transmission => ({ speaker: "pilot", text, callsign: ac.callsign, priority });

    if (ac.emergency && !old.emergency) {
      const what = ac.emergency.kind === "ENGINE" ? "engine failure" : "fuel emergency";
      return pilot(`Mayday, mayday, mayday, ${cs}, ${what}, request priority landing.`, 4);
    }
    if (ac.phase === old.phase) return null;

    const recent = this.commanded.get(ac.id);
    if (recent && COMMANDED[recent.type] === ac.phase && s.time - recent.time < COMMAND_MEMORY) return null;

    switch (ac.phase) {
      case "HOLDING":
        return pilot(`${cs}, no landing clearance, entering the hold.`, 2);
      case "GO_AROUND":
        return pilot(`${cs}, going around.`, 3);
      case "TAXI_IN":
        return old.phase === "LANDING" ? pilot(`${cs}, runway vacated.`) : null;
      case "AWAITING_GATE":
        return pilot(`${cs}, request gate assignment.`);
      case "READY":
        return pilot(`Ground, ${cs}, at ${ac.gate ? `gate ${digits(ac.gate.slice(1))}` : "the gate"}, ready for push and start.`, 2);
      case "AWAITING_TAXI":
        return pilot(`${cs}, ready to taxi.`, 2);
      case "HOLD_SHORT":
        return pilot(`${cs}, holding short ${spokenRunway(s.runway)}, ready for departure.`, 2);
      default:
        return null;
    }
  }
}

function arrivalCall(ac: AircraftSnapshot): Transmission | null {
  if (ac.phase !== "APPROACH") return null;
  return {
    speaker: "pilot",
    text: `Tower, ${spokenCallsign(ac.callsign)}, with you on the approach.`,
    callsign: ac.callsign,
    priority: 1,
  };
}

function handoff(ac: AircraftSnapshot): Transmission[] {
  const cs = spokenCallsign(ac.callsign);
  return [
    { speaker: "atc", text: `${cs}, contact departure, good day.`, callsign: ac.callsign, priority: 1 },
    { speaker: "pilot", text: `Departure, ${cs}, good day.`, callsign: ac.callsign, priority: 1 },
  ];
}

/**
 * Bounded queue for a single frequency. Calls are queued in groups (an
 * instruction with its readback). The most important call goes out first, so
 * the player's own instructions don't wait behind routine chatter; when the
 * queue overflows, the lowest-priority, oldest group is dropped whole.
 */
export class Frequency {
  private items: Array<Transmission & { at: number; group: number }> = [];
  private groups = 0;

  constructor(
    private readonly capacity = 4,
    /** Real seconds a call stays worth saying. */
    private readonly maxAge = 15,
  ) {}

  push(group: Transmission[], now: number): void {
    if (!group.length) return;
    const id = ++this.groups;
    for (const t of group) this.items.push({ ...t, at: now, group: id });
    while (this.items.length > this.capacity) {
      let worst = this.items[0]!;
      for (const t of this.items) if (t.priority < worst.priority) worst = t;
      this.items = this.items.filter((t) => t.group !== worst.group);
    }
  }

  next(now: number): Transmission | null {
    this.items = this.items.filter((t) => now - t.at <= this.maxAge);
    if (!this.items.length) return null;
    let best = 0;
    for (let i = 1; i < this.items.length; i++) {
      if (this.items[i]!.priority > this.items[best]!.priority) best = i;
    }
    const [t] = this.items.splice(best, 1);
    const { at: _at, group: _group, ...call } = t!;
    return call;
  }

  get length(): number {
    return this.items.length;
  }

  clear(): void {
    this.items = [];
  }
}
