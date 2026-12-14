"use client";
import { useShallow } from "zustand/react/shallow";
import { clock, simClock, weatherLine } from "@/client/format";
import { useSoundSettings } from "@/client/audio/settings";
import { effectiveQuality, useGraphics } from "@/client/graphics";
import { useLang, useT } from "@/client/lang";
import { useGame } from "@/client/store";

const SPEEDS = [1, 2, 4, 8] as const;

export function TopBar() {
  const s = useGame(
    useShallow((st) => ({
      minutes: st.snapshot?.clockMinutes ?? 360,
      timeScale: st.snapshot?.timeScale ?? 2,
      paused: st.snapshot?.paused ?? false,
      stats: st.snapshot?.stats,
      runwayBusy: (st.snapshot?.runwayOccupiedBy.length ?? 0) > 0,
      closure: st.snapshot?.runwayClosure ?? null,
      runway: st.snapshot?.runway ?? "09",
      change: st.snapshot?.runwayChange ?? null,
      snow: st.snapshot?.runwaySnow ?? 0,
      weather: st.snapshot?.weather ?? null,
      careerDay: st.setup?.mode === "career" ? st.setup.plan.day : null,
    })),
  );
  const setTimeScale = useGame((st) => st.setTimeScale);
  const togglePause = useGame((st) => st.togglePause);
  const openMenu = useGame((st) => st.openMenu);
  const t = useT();
  const st = s.stats;
  const onTime = st && st.completedMovements > 0 ? Math.round((st.onTimeMovements / st.completedMovements) * 100) : null;
  const incidents = st ? st.collisions + st.runwayIncursions + st.separationLosses + st.emergencyFailures : 0;
  const severe = s.weather && s.weather.kind !== "CLEAR" && s.weather.kind !== "CLOUDY";
  const runwayState = s.closure
    ? t("ui.runway.closedUntil", { work: t(`ui.runway.work.${s.closure.kind}`), time: simClock(s.closure.until) })
    : s.change
      ? t("ui.runway.changing", { rwy: s.change })
      : s.runwayBusy
        ? t("ui.runway.busy")
        : s.snow >= 0.15
          ? t("ui.runway.snow", { pct: Math.round(s.snow * 100) })
          : t("ui.runway.clear");
  const runwayClass = s.closure ? " closed" : s.change ? " changing" : s.runwayBusy ? " busy" : "";
  // A career shift counts the career's days, not the hours on this shift's clock.
  const day = s.careerDay ?? Math.floor(s.minutes / (24 * 60)) + 1;

  return (
    <header className="topbar">
      <div className="wordmark">
        AIRPORT <b>24H</b>
      </div>

      <div className="clock" aria-label={t("ui.top.localTime")}>
        <span className="clock-time">{clock(s.minutes)}</span>
        <span className="clock-meta">
          {t("ui.top.day", { day })} ·{" "}
          <span className={severe ? "wx-severe" : undefined}>{s.weather ? weatherLine(t, s.weather) : t("sim.weather.CLEAR")}</span>
        </span>
      </div>

      <dl className="metrics">
        <div>
          <dt>{t("ui.top.arrivals")}</dt>
          <dd>{st?.arrivals ?? 0}</dd>
        </div>
        <div>
          <dt>{t("ui.top.departures")}</dt>
          <dd>{st?.departures ?? 0}</dd>
        </div>
        <div>
          <dt>{t("ui.top.onTime")}</dt>
          <dd>{onTime === null ? "–" : `${onTime}%`}</dd>
        </div>
        <div className={incidents > 0 ? "metric-alert" : undefined}>
          <dt>{t("ui.top.incidents")}</dt>
          <dd>{incidents}</dd>
        </div>
        <div>
          <dt>{t("ui.top.score")}</dt>
          <dd>{st?.score ?? 0}</dd>
        </div>
        <div className={`metric-runway${runwayClass}`} title={s.closure ? t.w(s.closure.reason) : undefined}>
          <dt>{t("ui.top.runway", { rwy: s.runway })}</dt>
          <dd>{runwayState}</dd>
        </div>
      </dl>

      <div className="speed" role="group" aria-label={t("ui.speed.label")} data-ui="speed">
        <button type="button" className={s.paused ? "on" : ""} onClick={togglePause} title={t("ui.speed.pauseHint")}>
          {s.paused ? t("ui.speed.resume") : t("ui.speed.pause")}
        </button>
        {SPEEDS.map((v) => (
          <button
            key={v}
            type="button"
            className={!s.paused && s.timeScale === v ? "on" : ""}
            onClick={() => setTimeScale(v)}
          >
            ×{v}
          </button>
        ))}
      </div>

      <SettingsToggles className="speed toggles" />

      <button type="button" className="menu-button" onClick={openMenu} title={t("ui.menu.hint")}>
        {t("ui.menu.button")}
      </button>
    </header>
  );
}

/** Sound, radio voice, graphics quality and language: in the top bar (hidden on small screens) and the pause menu. */
/** Sound, radio and graphics; `language` adds the 한국어/English switch (pause menu only — the bar has no room). */
export function SettingsToggles({ className, language = false }: { className: string; language?: boolean }) {
  const sound = useSoundSettings(useShallow((st) => ({ enabled: st.enabled, radio: st.radio })));
  const toggleSound = useSoundSettings((st) => st.toggle);
  const toggleRadio = useSoundSettings((st) => st.toggleRadio);
  const graphics = useGraphics(useShallow((st) => ({ choice: st.choice, level: effectiveQuality(st) })));
  const cycleGraphics = useGraphics((st) => st.cycle);
  const setLang = useLang((st) => st.set);
  const t = useT();
  const other = t.lang === "ko" ? "en" : "ko";
  return (
    <div className={className} role="group" aria-label={t("ui.settings.label")}>
      <button
        type="button"
        className={sound.enabled ? "on" : ""}
        aria-pressed={sound.enabled}
        onClick={toggleSound}
        title={t("ui.settings.soundHint")}
      >
        {t("ui.settings.sound")}
      </button>
      <button
        type="button"
        className={sound.enabled && sound.radio ? "on" : ""}
        aria-pressed={sound.radio}
        disabled={!sound.enabled}
        onClick={toggleRadio}
        title={t("ui.settings.radioHint")}
      >
        {t("ui.settings.radio")}
      </button>
      <button
        type="button"
        onClick={cycleGraphics}
        title={
          graphics.choice === "auto"
            ? t("ui.settings.graphicsAuto", { level: t(`ui.quality.${graphics.level}`) })
            : t("ui.settings.graphicsCycle")
        }
      >
        {t("ui.settings.graphics", { q: t(`ui.quality.${graphics.choice}`) })}
      </button>
      {language && (
        <button
          type="button"
          lang={other}
          aria-label={`${t("ui.lang.label")}: ${t("ui.lang.other")}`}
          onClick={() => setLang(other)}
        >
          {t("ui.lang.other")}
        </button>
      )}
    </div>
  );
}
