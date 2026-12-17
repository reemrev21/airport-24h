"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { fromTower, logLines } from "@/client/comms";
import { simClock } from "@/client/format";
import { type T, useT } from "@/client/lang";
import { useGame } from "@/client/store";
import type { SimEvent } from "@/sim/types";

/** Lines the dock keeps, scrolled to the newest; older ones are in the full log. */
const DOCK_LINES = 40;
const LOG_LINES = 120;

/**
 * Keeps a scrolled list on its newest line as lines come in, unless the player has
 * scrolled up to read. Returns the list's ref and its scroll handler.
 */
function useFollow(last: number | undefined, filter?: unknown) {
  const list = useRef<HTMLOListElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    const el = list.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [last, filter]);
  const onScroll = (e: React.UIEvent<HTMLOListElement>) => {
    const el = e.currentTarget;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };
  return { list, onScroll };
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
 * The radio, the bottom dock's wider section: the last few dozen transmissions in a list of
 * fixed height that scrolls, and the whole log on demand (L), opening upward over the view.
 * Urgent items also come up as callouts, so nothing here needs to shout. Folded, the dock
 * keeps only its heads, and this one carries the newest line.
 */
export function CommsLog({ folded, onFold }: { folded: boolean; onFold: () => void }) {
  const events = useGame((s) => s.events);
  const open = useGame((s) => s.logOpen);
  const toggleLog = useGame((s) => s.toggleLog);
  const t = useT();

  const recent = events.slice(-DOCK_LINES);
  const newest = recent.at(-1);
  const { list, onScroll } = useFollow(folded ? undefined : newest?.id, folded);
  return (
    <section className={`dock-comms${open ? " comms-open" : ""}`} aria-label={t("ui.comms.label")}>
      <header className="panel-head">
        <h2>{t("ui.comms.label")}</h2>
        {/* Seen at a glance only; the full log is the one to read. */}
        <span className="comms-latest" aria-hidden="true">
          {folded && newest && (
            <>
              <time>{simClock(newest.time)}</time> {t.w(newest.message)}
            </>
          )}
        </span>
        <button type="button" className="panel-tool comms-more" onClick={toggleLog} aria-expanded={open}>
          {t("ui.comms.open")} <kbd>L</kbd>
        </button>
        <button type="button" className="panel-tool comms-fold" onClick={onFold} aria-expanded={!folded}>
          {folded ? t("ui.comms.unfold") : t("ui.comms.fold")}
        </button>
      </header>
      {!folded && (
        <ol ref={list} className="dock-body comms-ticker" aria-hidden="true" onScroll={onScroll}>
          {recent.map((e, i) => (
            <Line key={e.id} e={e} t={t} age={recent.length - 1 - i} />
          ))}
        </ol>
      )}
      {open && <LogDrawer events={events} t={t} />}
    </section>
  );
}

function LogDrawer({ events, t }: { events: SimEvent[]; t: T }) {
  const closeLog = useGame((s) => s.closeLog);
  const [alertsOnly, setAlertsOnly] = useState(false);

  const shown = logLines(events, alertsOnly, LOG_LINES);
  const { list, onScroll } = useFollow(shown.at(-1)?.id, alertsOnly);

  return (
    <div className="comms-drawer">
      <header className="panel-head comms-head">
        <h2>{t("ui.comms.label")}</h2>
        <label className="hud-switch">
          <input type="checkbox" checked={alertsOnly} onChange={(e) => setAlertsOnly(e.target.checked)} />
          {t("ui.comms.alertsOnly")}
        </label>
        <button type="button" className="panel-tool comms-close" onClick={closeLog} aria-expanded={true}>
          {t("ui.comms.close")} <kbd>L</kbd>
        </button>
      </header>
      <ol ref={list} className="comms-list" role="log" tabIndex={0} onScroll={onScroll}>
        {shown.map((e) => (
          <Line key={e.id} e={e} t={t} />
        ))}
        {shown.length === 0 && <li className="comms-empty">{t("ui.comms.empty")}</li>}
      </ol>
    </div>
  );
}
