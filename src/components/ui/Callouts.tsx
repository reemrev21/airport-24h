"use client";
import { useEffect, useState } from "react";
import { simClock } from "@/client/format";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";

/** How long a callout stays up while the game runs, real ms. */
const SHOW_MS = 9000;
const MAX_SHOWN = 2;

/**
 * Alert-level radio items held over the view for a few seconds: the ones a
 * controller must not miss while looking elsewhere. Click to select the
 * aircraft. Remount per session (the event ids start over).
 */
export function Callouts() {
  const events = useGame((s) => s.events);
  const paused = useGame((s) => s.snapshot?.paused ?? false);
  const select = useGame((s) => s.select);
  const t = useT();
  // What was already in the log when this mounted is old news.
  const [since] = useState(() => useGame.getState().events.at(-1)?.id ?? 0);
  const [gone, setGone] = useState<ReadonlySet<number>>(() => new Set());

  const shown = events
    .filter((e) => e.level === "alert" && e.id > since && !gone.has(e.id))
    .slice(-MAX_SHOWN)
    .reverse();
  const key = shown.map((e) => e.id).join(",");

  useEffect(() => {
    if (paused || !key) return;
    const ids = key.split(",").map(Number);
    const timer = setTimeout(() => setGone((g) => new Set([...g, ...ids])), SHOW_MS);
    return () => clearTimeout(timer);
  }, [key, paused]);

  const dismiss = (id: number) => setGone((g) => new Set([...g, id]));

  return (
    <div className="callouts" aria-label={t("ui.callout.label")}>
      {shown.map((e) => {
        const id = e.aircraftIds[0];
        return (
          <div key={e.id} className="callout" role="alert">
            <button
              type="button"
              className="callout-body"
              onClick={() => {
                if (id) select(id);
                dismiss(e.id);
              }}
            >
              <time>{simClock(e.time)}</time>
              <span>{t.w(e.message)}</span>
            </button>
            <button type="button" className="callout-x" onClick={() => dismiss(e.id)} aria-label={t("ui.callout.dismiss")}>
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
