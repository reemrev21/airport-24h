"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { simClock } from "@/client/format";
import { type T, useT } from "@/client/lang";
import { useGame } from "@/client/store";
import type { SimEvent } from "@/sim/types";

/** Lines the ticker keeps over the view; older ones are in the full log. */
const TICKER_LINES = 4;
const LOG_LINES = 120;

/** A transmission from the tower, as opposed to a report about the field. */
function fromTower(e: SimEvent): boolean {
  return typeof e.message !== "string" && e.message.k.startsWith("sim.atc.");
}

function Line({ e, t, age }: { e: SimEvent; t: T; age?: number }) {
  const select = useGame((s) => s.select);
  const id = e.aircraftIds[0];
  const tower = fromTower(e);
  return (
    <li className={`cline cline-${e.level}${tower ? " cline-tower" : ""}`} data-age={age}>
      <time>{simClock(e.time)}</time>
      {tower && <span className="cline-who">{t("ui.comms.tower")}</span>}
      <button type="button" onClick={() => id && select(id)} disabled={!id} tabIndex={age === undefined ? 0 : -1}>
        {t.w(e.message)}
      </button>
    </li>
  );
}

/**
 * The radio: a few fading lines over the bottom of the view, and the whole log
 * on demand (L). Urgent items also come up as callouts, so nothing here needs
 * to shout.
 */
export function CommsLog() {
  const events = useGame((s) => s.events);
  const open = useGame((s) => s.logOpen);
  const toggleLog = useGame((s) => s.toggleLog);
  const t = useT();

  const recent = events.slice(-TICKER_LINES);
  return (
    <section className={`comms${open ? " comms-open" : ""}`} aria-label={t("ui.comms.label")}>
      {open ? (
        <LogDrawer events={events} t={t} />
      ) : (
        <div className="comms-dock">
          <button type="button" className="comms-more" onClick={toggleLog} aria-expanded={false}>
            {t("ui.comms.open")} <kbd>L</kbd>
          </button>
          {/* Seen at a glance only; the full log is the one to read. */}
          <ol className="comms-ticker" aria-hidden="true">
            {recent.map((e, i) => (
              <Line key={e.id} e={e} t={t} age={recent.length - 1 - i} />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function LogDrawer({ events, t }: { events: SimEvent[]; t: T }) {
  const closeLog = useGame((s) => s.closeLog);
  const [alertsOnly, setAlertsOnly] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  // Follow new lines unless the player has scrolled up to read.
  const following = useRef(true);

  const shown = (alertsOnly ? events.filter((e) => e.level !== "info") : events).slice(-LOG_LINES);
  const last = shown.at(-1)?.id;

  useLayoutEffect(() => {
    const el = list.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [last, alertsOnly]);

  return (
    <div className="comms-drawer">
      <header className="comms-head">
        <h2>{t("ui.comms.label")}</h2>
        <label className="hud-switch">
          <input type="checkbox" checked={alertsOnly} onChange={(e) => setAlertsOnly(e.target.checked)} />
          {t("ui.comms.alertsOnly")}
        </label>
        <button type="button" className="comms-close" onClick={closeLog} aria-expanded={true}>
          {t("ui.comms.close")} <kbd>L</kbd>
        </button>
      </header>
      <ol
        ref={list}
        className="comms-list"
        role="log"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
      >
        {shown.map((e) => (
          <Line key={e.id} e={e} t={t} />
        ))}
        {shown.length === 0 && <li className="comms-empty">{t("ui.comms.empty")}</li>}
      </ol>
    </div>
  );
}
