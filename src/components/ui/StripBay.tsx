"use client";
import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { COMMAND_LABEL, STOP_COMMANDS, flightDelay, gameMinutes, isArrivalSide, simClock } from "@/client/format";
import { useT } from "@/client/lang";
import { useStackedLayout } from "@/client/stacked";
import { useGame } from "@/client/store";
import type { AircraftSnapshot, Phase, UpcomingFlight } from "@/sim/types";
import { StripDetail } from "./StripDetail";
import { WarnMark } from "./TopBar";

const NO_AIRCRAFT: AircraftSnapshot[] = [];
const NO_UPCOMING: UpcomingFlight[] = [];

const AIR: Phase[] = ["APPROACH", "HOLDING", "FINAL", "GO_AROUND"];
const GROUND_ORDER: Phase[] = [
  "LANDING",
  "TAXI_IN",
  "AWAITING_GATE",
  "LINE_UP",
  "HOLD_SHORT",
  "TAXI_OUT",
  "AWAITING_TAXI",
  "PUSHBACK",
  "READY",
  "TURNAROUND",
  "TAKEOFF_ROLL",
  "CRASHED",
];

/** Which way a flight is going: in to the field, or out of it. Shape, not colour, tells them apart. */
function Direction({ arrival }: { arrival: boolean }) {
  return (
    <svg className="strip-dir" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
      <path
        d={arrival ? "M2 2 8 8M8 3.5V8H3.5" : "M2 8 8 2M3.5 2H8v4.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
}

function Strip({ a, now, selected, handsOff }: { a: AircraftSnapshot; now: number; selected: boolean; handsOff: boolean }) {
  const select = useGame((s) => s.select);
  const t = useT();
  const arrival = isArrivalSide(a.phase);
  const scheduled = arrival ? a.flight.sta : a.flight.std;
  const late = flightDelay(a, now) ?? 0;
  // The instruction it is waiting for, if any: what the panel would offer first.
  const offered = a.available.filter((c) => c !== "ASSIGN_GATE" && c !== "HOLD_POSITION");
  const wantsGate = arrival && !a.gate && a.phase !== "CRASHED";
  const needsYou = !handsOff && (offered.length > 0 || wantsGate);
  const next = offered.find((c) => !STOP_COMMANDS.has(c)) ?? offered[0];
  const nextLabel = next ? COMMAND_LABEL[next] : wantsGate ? t("ui.panel.assignGate") : null;
  // Ground handling as one figure: the mean of its tasks.
  const service = a.turnaround && a.turnaround.length > 0 ? a.turnaround.reduce((sum, k) => sum + k.progress, 0) / a.turnaround.length : null;
  // On a phone held upright the strip opens where it sits; anywhere wider, its panel is on the right (DetailDock).
  const inline = useStackedLayout();
  const ref = useRef<HTMLLIElement>(null);
  // An aircraft picked in the scene brings its strip, and what opens under it, into the rack's view.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <li ref={ref} className={selected ? (inline ? "open" : "picked") : undefined}>
      <button
        type="button"
        className={`strip ${arrival ? "strip-arr" : "strip-dep"}${selected ? " strip-selected" : ""}${needsYou ? " strip-needs" : ""}${a.phase === "CRASHED" ? " strip-crashed" : ""}${a.emergency ? " strip-emergency" : ""}`}
        data-aircraft={a.id}
        aria-expanded={inline ? selected : undefined}
        aria-pressed={inline ? undefined : selected}
        onClick={() => select(selected ? null : a.id)}
      >
        <Direction arrival={arrival} />
        <span className="visually-hidden">{t(arrival ? "ui.strip.arr" : "ui.strip.dep")}</span>
        <span className="strip-cs">{a.callsign}</span>
        <span className="strip-phase">
          {a.emergency ? (
            <b className="strip-mayday">
              MAYDAY {t(a.emergency.kind === "FUEL" ? "ui.strip.fuel" : "ui.strip.engine")}{" "}
              {a.emergency.overdue
                ? t("ui.strip.overdue")
                : t("ui.duration.m", { m: Math.max(0, gameMinutes(a.emergency.deadline - now)) })}
            </b>
          ) : (
            <>
              {t(`ui.phase.${a.phase}`)}
              {a.trafficHold ? ` · ${t("ui.strip.trafficHold")}` : a.holdPosition ? ` · ${t("ui.strip.holdPosition")}` : ""}
            </>
          )}
        </span>
        <span className="strip-gate">{a.gate ?? "—"}</span>
        <span className="strip-sub">
          <span className="strip-type">{a.type}</span>
          <span className="strip-route">{arrival ? a.flight.origin : a.flight.destination}</span>
        </span>
        <span className="strip-next">
          {needsYou ? (
            <span className="strip-flag">
              <WarnMark />
              <span className="visually-hidden">{t("ui.strip.needsYou")}</span>
              {nextLabel}
            </span>
          ) : service !== null ? (
            <span className="strip-service">{Math.round(service * 100)}%</span>
          ) : null}
        </span>
        <span className={`strip-time${late > 15 ? " late" : ""}`}>{scheduled !== null ? simClock(scheduled) : ""}</span>
        {service !== null && (
          <span className="strip-progress" aria-hidden>
            <i style={{ transform: `scaleX(${service})` }} />
          </span>
        )}
      </button>
      {selected && inline && <StripDetail a={a} />}
    </li>
  );
}

/**
 * The selected aircraft's details and instructions, on the right of the view: apart
 * from the rack, so choosing a strip moves none of the others. Not on a phone held
 * upright, where there is no right-hand side: there the strip opens in the rack.
 */
export function DetailDock() {
  const inline = useStackedLayout();
  const a = useGame((s) => (s.selectedId ? (s.snapshot?.aircraft.find((x) => x.id === s.selectedId) ?? null) : null));
  const select = useGame((s) => s.select);
  const t = useT();
  if (inline || !a) return null;
  return (
    <aside className="dock">
      <header className="dock-head">
        <h2>
          <span className="strip-cs">{a.callsign}</span>
          <span className="dock-type">{a.type}</span>
        </h2>
        <button type="button" className="icon-button" onClick={() => select(null)} aria-label={t("ui.panel.close")} title={t("ui.panel.close")}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
            <path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </header>
      <StripDetail a={a} docked />
    </aside>
  );
}

export function StripBay() {
  const { aircraft, now, upcoming, handsOff } = useGame(
    useShallow((s) => ({
      aircraft: s.snapshot?.aircraft ?? NO_AIRCRAFT,
      now: s.snapshot?.time ?? 0,
      upcoming: s.snapshot?.upcoming ?? NO_UPCOMING,
      // While the automatic controller runs the field no strip waits on the player.
      handsOff: s.snapshot?.session.autopilot ?? false,
    })),
  );
  const selectedId = useGame((s) => s.selectedId);
  const t = useT();

  const air = aircraft
    .filter((a) => AIR.includes(a.phase))
    .sort((a, b) => Number(!!b.emergency) - Number(!!a.emergency) || (a.flight.sta ?? 0) - (b.flight.sta ?? 0));
  const ground = aircraft
    .filter((a) => GROUND_ORDER.includes(a.phase))
    .sort((a, b) => GROUND_ORDER.indexOf(a.phase) - GROUND_ORDER.indexOf(b.phase));
  const out = aircraft.filter((a) => a.phase === "CLIMB");
  const strip = (a: AircraftSnapshot) => <Strip key={a.id} a={a} now={now} selected={a.id === selectedId} handsOff={handsOff} />;

  return (
    <aside className="bay" aria-label={t("ui.bay.label")}>
      <section>
        <h2>
          {t("ui.bay.approach")} <span>{air.length}</span>
        </h2>
        <ul>
          {air.map(strip)}
          {air.length === 0 && <li className="bay-empty">{t("ui.bay.noApproach")}</li>}
        </ul>
      </section>
      <section>
        <h2>
          {t("ui.bay.ground")} <span>{ground.length}</span>
        </h2>
        <ul>
          {ground.map(strip)}
          {ground.length === 0 && <li className="bay-empty">{t("ui.bay.noGround")}</li>}
        </ul>
      </section>
      {out.length > 0 && (
        <section>
          <h2>
            {t("ui.bay.climb")} <span>{out.length}</span>
          </h2>
          <ul>{out.map(strip)}</ul>
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="bay-upcoming">
          <h2>{t("ui.bay.upcoming")}</h2>
          <ul>
            {upcoming.slice(0, 4).map((f) => (
              <li key={f.callsign}>
                <span>{simClock(f.scheduled)}</span>
                <span>{f.callsign}</span>
                <span>{f.type}</span>
                <span>{f.origin}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {selectedId === null && (
        <div className="bay-help">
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
        </div>
      )}
    </aside>
  );
}
