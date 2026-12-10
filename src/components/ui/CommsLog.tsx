"use client";
import { simClock } from "@/client/format";
import { useGame } from "@/client/store";

export function CommsLog() {
  const events = useGame((s) => s.events);
  const select = useGame((s) => s.select);
  const recent = events.slice(-40).reverse();
  return (
    <section className="comms" aria-label="교신 기록">
      <ol aria-live="polite">
        {recent.map((e) => (
          <li key={e.id} className={`comms-${e.level}`}>
            <time>{simClock(e.time)}</time>
            <button type="button" onClick={() => e.aircraftIds[0] && select(e.aircraftIds[0])} disabled={!e.aircraftIds[0]}>
              {e.message}
            </button>
          </li>
        ))}
        {recent.length === 0 && <li className="comms-empty">아직 교신이 없습니다.</li>}
      </ol>
    </section>
  );
}
