"use client";
import { simClock } from "@/client/format";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";

export function CommsLog() {
  const events = useGame((s) => s.events);
  const select = useGame((s) => s.select);
  const t = useT();
  const recent = events.slice(-40).reverse();
  return (
    <section className="comms" aria-label={t("ui.comms.label")}>
      <ol role="log" aria-live="polite">
        {recent.map((e) => (
          <li key={e.id} className={`comms-${e.level}`}>
            <time>{simClock(e.time)}</time>
            <button type="button" onClick={() => e.aircraftIds[0] && select(e.aircraftIds[0])} disabled={!e.aircraftIds[0]}>
              {t.w(e.message)}
            </button>
          </li>
        ))}
        {recent.length === 0 && <li className="comms-empty">{t("ui.comms.empty")}</li>}
      </ol>
    </section>
  );
}
