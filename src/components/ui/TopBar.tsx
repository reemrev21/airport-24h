"use client";
import { useShallow } from "zustand/react/shallow";
import { clock, figure, percent, simClock, visibilityText, windText } from "@/client/format";
import { useSoundSettings } from "@/client/audio/settings";
import { effectiveQuality, useGraphics } from "@/client/graphics";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { LangPicker } from "./LangPicker";
import { ThemeMenu } from "./ThemePicker";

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
      {/* Time and operating day: the one figure everything else is read against. */}
      <div className="tb-group tb-time" aria-label={t("ui.top.localTime")}>
        <span className="tb-clock">{clock(s.minutes)}</span>
        <span className="tb-day">{t("ui.top.day", { day })}</span>
      </div>

      <dl className={`tb-group tb-fields tb-wx${severe ? " wx-severe" : ""}`}>
        <div>
          <dt>{t("ui.hud.weather")}</dt>
          <dd>
            {severe && <WarnMark />}
            {t(`sim.weather.${s.weather?.kind ?? "CLEAR"}`)}
          </dd>
        </div>
        {s.weather && (
          <>
            <div className="tb-wind">
              <dt>{t("ui.top.wind")}</dt>
              <dd className="num">{windText(t, s.weather)}</dd>
            </div>
            <div className="tb-vis">
              <dt>{t("ui.top.visibility")}</dt>
              <dd className="num">{visibilityText(t, s.weather)}</dd>
            </div>
          </>
        )}
      </dl>

      <dl className={`tb-group tb-fields tb-runway${runwayClass}`} title={s.closure ? t.w(s.closure.reason) : undefined}>
        <div>
          <dt>{t("ui.top.runway", { rwy: s.runway })}</dt>
          <dd>
            <span className="tb-lamp" aria-hidden />
            {runwayState}
          </dd>
        </div>
      </dl>

      <dl className="tb-group tb-fields tb-traffic">
        <div>
          <dt>{t("ui.top.arrivals")}</dt>
          <dd className="num">{st?.arrivals ?? 0}</dd>
        </div>
        <div>
          <dt>{t("ui.top.departures")}</dt>
          <dd className="num">{st?.departures ?? 0}</dd>
        </div>
      </dl>

      <dl className="tb-group tb-fields tb-score">
        <div className="tb-ontime">
          <dt>{t("ui.top.onTime")}</dt>
          <dd className="num">{onTime === null ? "–" : percent(t, onTime)}</dd>
        </div>
        <div className={incidents > 0 ? "tb-alert" : undefined}>
          <dt>{t("ui.top.incidents")}</dt>
          <dd className="num">
            {incidents > 0 && <WarnMark />}
            {incidents}
          </dd>
        </div>
        <div className="tb-points">
          <dt>{t("ui.top.score")}</dt>
          <dd className="num">{figure(t, st?.score ?? 0)}</dd>
        </div>
      </dl>

      <div className="tb-space" />

      <div className="speed" role="group" aria-label={t("ui.speed.label")} data-ui="speed">
        <button
          type="button"
          className={`speed-pause${s.paused ? " on" : ""}`}
          aria-pressed={s.paused}
          onClick={togglePause}
          title={t("ui.speed.pauseHint")}
        >
          {s.paused ? t("ui.speed.resume") : t("ui.speed.pause")}
        </button>
        {SPEEDS.map((v) => (
          <button
            key={v}
            type="button"
            className={!s.paused && s.timeScale === v ? "on" : ""}
            aria-pressed={!s.paused && s.timeScale === v}
            onClick={() => setTimeScale(v)}
          >
            ×{v}
          </button>
        ))}
      </div>

      <SettingsToggles className="speed toggles" />
      <ThemeMenu />
      <LangPicker className="tb-lang" />

      <button type="button" className="menu-button" onClick={openMenu} title={t("ui.menu.hint")}>
        {t("ui.menu.button")}
      </button>
    </header>
  );
}

/** A caution triangle: a state that is not the usual one is marked by shape as well as colour. */
export function WarnMark() {
  return (
    <svg className="warn-mark" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <path d="M6 1.2 11.2 10.6H.8Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6 4.6v3M6 8.9v.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Sound, radio voice and graphics quality: in the top bar (hidden on narrower screens) and the pause menu. */
export function SettingsToggles({ className }: { className: string }) {
  const sound = useSoundSettings(useShallow((st) => ({ enabled: st.enabled, radio: st.radio })));
  const toggleSound = useSoundSettings((st) => st.toggle);
  const toggleRadio = useSoundSettings((st) => st.toggleRadio);
  const graphics = useGraphics(useShallow((st) => ({ choice: st.choice, level: effectiveQuality(st) })));
  const cycleGraphics = useGraphics((st) => st.cycle);
  const t = useT();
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
    </div>
  );
}
