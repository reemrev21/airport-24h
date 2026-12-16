"use client";
import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { flightDelay, gameMinutes, isArrivalSide, simClock } from "@/client/format";
import { useT } from "@/client/lang";
import { useStackedLayout } from "@/client/stacked";
import { useGame } from "@/client/store";
import type { AircraftSnapshot, Phase, UpcomingFlight } from "@/sim/types";
import { StripDetail } from "./StripDetail";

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

function Strip({ a, now, selected }: { a: AircraftSnapshot; now: number; selected: boolean }) {
  const select = useGame((s) => s.select);
  const t = useT();
  const arrival = isArrivalSide(a.phase);
  const scheduled = arrival ? a.flight.sta : a.flight.std;
  const late = flightDelay(a, now) ?? 0;
  const needsYou = a.available.some((c) => c !== "ASSIGN_GATE" && c !== "HOLD_POSITION") || (arrival && !a.gate && a.phase !== "CRASHED");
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
        className={`strip ${arrival ? "strip-arr" : "strip-dep"}${selected ? " strip-selected" : ""}${a.phase === "CRASHED" ? " strip-crashed" : ""}${a.emergency ? " strip-emergency" : ""}`}
        data-aircraft={a.id}
        aria-expanded={inline ? selected : undefined}
        aria-pressed={inline ? undefined : selected}
        onClick={() => select(selected ? null : a.id)}
      >
        <span className="strip-cs">{a.callsign}</span>
        <span className="strip-type">{a.type}</span>
        <span className="strip-route">{arrival ? a.flight.origin : a.flight.destination}</span>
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
        <span className={`strip-time${late > 15 ? " late" : ""}`}>
          {scheduled !== null ? simClock(scheduled) : ""}
        </span>
        {needsYou && <span className="strip-flag" aria-label={t("ui.strip.needsYou")} />}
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
  if (inline || !a) return null;
  return (
    <aside className="dock">
      <h2 className="dock-head">
        <span className="strip-cs">{a.callsign}</span>
        <span>{a.type}</span>
      </h2>
      <StripDetail a={a} />
    </aside>
  );
}

export function StripBay() {
  const { aircraft, now, upcoming } = useGame(
    useShallow((s) => ({
      aircraft: s.snapshot?.aircraft ?? NO_AIRCRAFT,
      now: s.snapshot?.time ?? 0,
      upcoming: s.snapshot?.upcoming ?? NO_UPCOMING,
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

  return (
    <aside className="bay" aria-label={t("ui.bay.label")}>
      <section>
        <h2>
          {t("ui.bay.approach")} <span>{air.length}</span>
        </h2>
        <ul>
          {air.map((a) => (
            <Strip key={a.id} a={a} now={now} selected={a.id === selectedId} />
          ))}
          {air.length === 0 && <li className="bay-empty">{t("ui.bay.noApproach")}</li>}
        </ul>
      </section>
      <section>
        <h2>
          {t("ui.bay.ground")} <span>{ground.length}</span>
        </h2>
        <ul>
          {ground.map((a) => (
            <Strip key={a.id} a={a} now={now} selected={a.id === selectedId} />
          ))}
        </ul>
      </section>
      {out.length > 0 && (
        <section>
          <h2>
            {t("ui.bay.climb")} <span>{out.length}</span>
          </h2>
          <ul>
            {out.map((a) => (
              <Strip key={a.id} a={a} now={now} selected={a.id === selectedId} />
            ))}
          </ul>
        </section>
      )}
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
