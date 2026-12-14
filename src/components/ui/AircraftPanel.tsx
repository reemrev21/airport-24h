"use client";
import {
  COMMAND_LABEL,
  MS_TO_KT,
  M_TO_FT,
  STOP_COMMANDS,
  flightDelay,
  gameMinutes,
  isArrivalSide,
  simClock,
} from "@/client/format";
import { useT } from "@/client/lang";
import { useLayout } from "@/client/layout";
import { useGame } from "@/client/store";
import { Refusal } from "./Refusal";
import { AIRCRAFT_TYPES, ON_TIME_TOLERANCE } from "@/sim/constants";
import type { CommandType, GateStatus, Phase } from "@/sim/types";

const NO_GATES: GateStatus[] = [];

/** Phases with a word on what the aircraft is waiting for (`ui.panel.hint.<phase>`). */
const HINT_PHASES = ["APPROACH", "HOLDING", "FINAL", "AWAITING_GATE", "READY", "AWAITING_TAXI", "HOLD_SHORT", "LINE_UP"] as const;
type HintPhase = (typeof HINT_PHASES)[number];

function hasHint(p: Phase): p is HintPhase {
  return (HINT_PHASES as readonly Phase[]).includes(p);
}

export function AircraftPanel() {
  const a = useGame((s) => s.snapshot?.aircraft.find((x) => x.id === s.selectedId) ?? null);
  const gates = useGame((s) => s.snapshot?.gates ?? NO_GATES);
  const now = useGame((s) => s.snapshot?.time ?? 0);
  const closure = useGame((s) => s.snapshot?.runwayClosure ?? null);
  const runway = useGame((s) => s.snapshot?.runway ?? "09");
  const runwayChange = useGame((s) => s.snapshot?.runwayChange ?? null);
  const send = useGame((s) => s.send);
  const select = useGame((s) => s.select);
  const camera = useGame((s) => s.camera);
  const setCamera = useGame((s) => s.setCamera);
  const mode = useGame((s) => s.snapshot?.session.mode ?? "endless");
  const autopilot = useGame((s) => s.snapshot?.session.autopilot ?? false);
  const layout = useLayout();
  const t = useT();

  if (!a) {
    return (
      <aside className="panel panel-empty">
        <p>{t("ui.panel.empty")}</p>
        <p className="panel-keys">
          {/* Each key keeps its label on the same line. */}
          <span>
            <kbd>Space</kbd> {t("ui.panel.keyPause")}
          </span>
          <span>
            <kbd>Esc</kbd> {t("ui.panel.keyEsc")}
          </span>
          <span>
            <kbd>L</kbd> {t("ui.panel.keyLog")}
          </span>
        </p>
      </aside>
    );
  }

  const arrival = isArrivalSide(a.phase);
  const scheduled = arrival ? a.flight.sta : a.flight.std;
  const delay = flightDelay(a, now);
  // Until the moment that settles punctuality (touchdown, or pushback), when it has to happen by.
  const settled = arrival ? a.flight.ata !== null : a.flight.offBlock !== null;
  const deadline = scheduled === null || settled ? null : scheduled + ON_TIME_TOLERANCE;
  // While the automatic controller runs the field the player only watches.
  const handsOff = autopilot;
  const commands = handsOff ? [] : a.available.filter((c): c is Exclude<CommandType, "ASSIGN_GATE"> => c !== "ASSIGN_GATE");
  const canGate = !handsOff && a.available.includes("ASSIGN_GATE");
  const perf = AIRCRAFT_TYPES[a.type];
  const waitsForRunway = ["APPROACH", "HOLDING", "GO_AROUND", "HOLD_SHORT", "AWAITING_TAXI", "TAXI_OUT"].includes(a.phase);
  const closureNote = closure !== null && waitsForRunway;
  const changeNote = !closureNote && runwayChange !== null && waitsForRunway;

  return (
    <aside className="panel" aria-label={t("ui.panel.label", { cs: a.callsign })}>
      <header className={`panel-head ${arrival ? "strip-arr" : "strip-dep"}`}>
        <div>
          <h2>{a.callsign}</h2>
          <p>
            {a.flight.airline} · {perf.name}
          </p>
        </div>
        <button type="button" className="panel-close" onClick={() => select(null)} aria-label={t("ui.panel.close")}>
          ×
        </button>
      </header>

      <p className="panel-route">
        {a.flight.origin} <span aria-hidden>—</span> RKXX <span aria-hidden>—</span> {a.flight.destination}
      </p>

      <dl className="panel-data">
        <div>
          <dt>{t("ui.panel.phase")}</dt>
          <dd>{t(`ui.phase.${a.phase}`)}</dd>
        </div>
        <div>
          <dt>{t("ui.panel.alt")}</dt>
          <dd>{a.onGround ? t("ui.panel.onGround") : `${Math.round((a.alt * M_TO_FT) / 10) * 10} ft`}</dd>
        </div>
        <div>
          <dt>{t("ui.panel.speed")}</dt>
          <dd>{Math.round(a.speed * MS_TO_KT)} kt</dd>
        </div>
        <div>
          <dt>{t("ui.panel.gate")}</dt>
          <dd>{a.gate ?? t("ui.panel.noGate")}</dd>
        </div>
        <div>
          <dt>{t(arrival ? "ui.panel.sta" : "ui.panel.std")}</dt>
          <dd>{scheduled !== null ? simClock(scheduled) : "—"}</dd>
        </div>
        <div>
          <dt>{t("ui.panel.delay")}</dt>
          <dd className={delay !== null && delay > 15 ? "late" : undefined}>
            {delay === null ? "—" : delay > 0 ? `+${t("ui.duration.m", { m: delay })}` : t("ui.panel.onTime")}
          </dd>
        </div>
      </dl>

      {deadline !== null && !handsOff && (
        <p className={`panel-deadline${now > deadline ? " late" : ""}`}>
          {now > deadline
            ? t("ui.panel.deadline.late", { time: simClock(deadline) })
            : t(arrival ? "ui.panel.deadline.arr" : "ui.panel.deadline.dep", { time: simClock(deadline) })}
        </p>
      )}

      {a.turnaround && (
        <ul className="turnaround" aria-label={t("ui.phase.TURNAROUND")}>
          {a.turnaround.map((task) => (
            <li key={task.key}>
              <span>{t(`ui.task.${task.key}`)}</span>
              <meter min={0} max={1} value={task.progress} />
            </li>
          ))}
        </ul>
      )}

      {a.emergency && (
        <p className="panel-emergency" role="alert">
          <b>MAYDAY · {t(a.emergency.kind === "FUEL" ? "ui.panel.fuelEmergency" : "ui.panel.engineFailure")}</b>
          {a.emergency.inspectUntil !== null
            ? t("ui.panel.inspecting", { time: simClock(a.emergency.inspectUntil) })
            : a.emergency.overdue
              ? t("ui.panel.overdue")
              : t("ui.panel.deadline", {
                  time: simClock(a.emergency.deadline),
                  left: Math.max(0, gameMinutes(a.emergency.deadline - now)),
                })}
        </p>
      )}
      {closureNote && (
        <p className="panel-hint panel-hint-warn">
          {t("ui.panel.closure", {
            reason: t.w(closure.reason),
            rwy: runway,
            work: t(`ui.panel.closureWork.${closure.kind}`),
            time: simClock(closure.until),
          })}
        </p>
      )}
      {changeNote && (
        <p className="panel-hint panel-hint-warn">
          {t("ui.panel.runwayChange", { rwy: runwayChange })}
        </p>
      )}
      {!closureNote && !changeNote && hasHint(a.phase) && <p className="panel-hint">{t(`ui.panel.hint.${a.phase}`)}</p>}
      {a.trafficHold && <p className="panel-hint">{t("ui.panel.trafficHold")}</p>}

      {handsOff && (
        <p className="panel-hint panel-hint-auto" data-badge={t("ui.hud.autopilot")}>
          {t(mode === "observe" ? "ui.panel.autoObserve" : "ui.panel.autoSandbox")}
        </p>
      )}

      {commands.length > 0 && (
        <div className="signs" role="group" aria-label={t("ui.panel.commands")}>
          {commands.map((c) => (
            <button
              key={c}
              type="button"
              className={STOP_COMMANDS.has(c) ? "sign sign-stop" : "sign sign-go"}
              data-command={c}
              onClick={() => send({ type: c, aircraftId: a.id })}
            >
              {c === "TAXI_TO_RUNWAY" ? `${COMMAND_LABEL[c]} ${runway}` : COMMAND_LABEL[c]}
            </button>
          ))}
        </div>
      )}

      {canGate && (
        <div className="gates" role="group" aria-label={t("ui.panel.assignGate")}>
          <span className="gates-label">{t("ui.panel.assignGate")}</span>
          {layout.gateIds.map((g) => {
            const st = gates.find((x) => x.id === g);
            const owner = st?.occupiedBy ?? st?.reservedBy ?? null;
            const mine = owner === a.id;
            const broken = st?.outOfServiceUntil ?? null;
            // An A380 only fits the code F stand.
            const tooSmall = a.type === "A380" && !layout.gates[g]?.heavy;
            return (
              <button
                key={g}
                type="button"
                className={`sign sign-location${mine ? " mine" : ""}${broken !== null ? " broken" : ""}${layout.gates[g]?.heavy ? " heavy" : ""}`}
                disabled={(owner !== null && !mine) || broken !== null || tooSmall}
                title={
                  broken !== null
                    ? t("ui.panel.gateBroken", { time: simClock(broken) })
                    : tooSmall
                      ? t("ui.panel.gateTooSmall")
                      : owner && !mine
                        ? t("ui.panel.gateBusy")
                        : layout.gates[g]?.heavy
                          ? t("ui.panel.gateHeavy")
                          : undefined
                }
                onClick={() => send({ type: "ASSIGN_GATE", aircraftId: a.id, gate: g })}
              >
                {g}
              </button>
            );
          })}
        </div>
      )}

      <Refusal aircraftId={a.id} />

      <div className="panel-views" role="group" aria-label={t("ui.panel.views")}>
        <button type="button" className={camera === "follow" ? "on" : ""} onClick={() => setCamera("follow")}>
          {t("ui.camera.follow")}
        </button>
        <button type="button" className={camera === "tower" ? "on" : ""} onClick={() => setCamera("tower")}>
          {t("ui.panel.viewTower")}
        </button>
      </div>
    </aside>
  );
}
