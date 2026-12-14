"use client";
import { useShallow } from "zustand/react/shallow";
import { clock, simClock, weatherLine } from "@/client/format";
import { useSoundSettings } from "@/client/audio/settings";
import { QUALITY_LABEL, effectiveQuality, useGraphics } from "@/client/graphics";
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
  const st = s.stats;
  const onTime = st && st.completedMovements > 0 ? Math.round((st.onTimeMovements / st.completedMovements) * 100) : null;
  const incidents = st ? st.collisions + st.runwayIncursions + st.separationLosses + st.emergencyFailures : 0;
  const severe = s.weather && s.weather.kind !== "CLEAR" && s.weather.kind !== "CLOUDY";
  const closureWork =
    s.closure?.kind === "SNOW_REMOVAL" ? "제설" : s.closure?.kind === "BIRD_STRIKE" ? "잔해 수거" : "폐쇄";
  const runwayState = s.closure
    ? `${closureWork} ~${simClock(s.closure.until)}`
    : s.change
      ? `${s.change}(으)로 전환 대기`
      : s.runwayBusy
        ? "사용 중"
        : s.snow >= 0.15
          ? `적설 ${Math.round(s.snow * 100)}%`
          : "비어 있음";
  const runwayClass = s.closure ? " closed" : s.change ? " changing" : s.runwayBusy ? " busy" : "";
  // A career shift counts the career's days, not the hours on this shift's clock.
  const day = s.careerDay ?? Math.floor(s.minutes / (24 * 60)) + 1;

  return (
    <header className="topbar">
      <div className="wordmark">
        AIRPORT <b>24H</b>
      </div>

      <div className="clock" aria-label="현지 시각">
        <span className="clock-time">{clock(s.minutes)}</span>
        <span className="clock-meta">
          {day}일차 · <span className={severe ? "wx-severe" : undefined}>{s.weather ? weatherLine(s.weather) : "맑음"}</span>
        </span>
      </div>

      <dl className="metrics">
        <div>
          <dt>도착</dt>
          <dd>{st?.arrivals ?? 0}</dd>
        </div>
        <div>
          <dt>출발</dt>
          <dd>{st?.departures ?? 0}</dd>
        </div>
        <div>
          <dt>정시율</dt>
          <dd>{onTime === null ? "–" : `${onTime}%`}</dd>
        </div>
        <div className={incidents > 0 ? "metric-alert" : undefined}>
          <dt>사고·위반</dt>
          <dd>{incidents}</dd>
        </div>
        <div>
          <dt>점수</dt>
          <dd>{st?.score ?? 0}</dd>
        </div>
        <div className={`metric-runway${runwayClass}`} title={s.closure?.reason}>
          <dt>활주로 {s.runway}</dt>
          <dd>{runwayState}</dd>
        </div>
      </dl>

      <div className="speed" role="group" aria-label="시뮬레이션 속도" data-ui="speed">
        <button type="button" className={s.paused ? "on" : ""} onClick={togglePause} title="일시정지 (Space)">
          {s.paused ? "재개" : "정지"}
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

      <button type="button" className="menu-button" onClick={openMenu} title="일시정지 메뉴 (Esc)">
        메뉴
      </button>
    </header>
  );
}

/** Sound, radio voice and graphics quality: in the top bar (hidden on small screens) and the pause menu. */
export function SettingsToggles({ className }: { className: string }) {
  const sound = useSoundSettings(useShallow((st) => ({ enabled: st.enabled, radio: st.radio })));
  const toggleSound = useSoundSettings((st) => st.toggle);
  const toggleRadio = useSoundSettings((st) => st.toggleRadio);
  const graphics = useGraphics(useShallow((st) => ({ choice: st.choice, level: effectiveQuality(st) })));
  const cycleGraphics = useGraphics((st) => st.cycle);
  return (
    <div className={className} role="group" aria-label="소리·화질">
      <button
        type="button"
        className={sound.enabled ? "on" : ""}
        aria-pressed={sound.enabled}
        onClick={toggleSound}
        title="엔진음·환경음·교신 전체"
      >
        소리
      </button>
      <button
        type="button"
        className={sound.enabled && sound.radio ? "on" : ""}
        aria-pressed={sound.radio}
        disabled={!sound.enabled}
        onClick={toggleRadio}
        title="관제사·조종사 무전 음성"
      >
        교신
      </button>
      <button
        type="button"
        onClick={cycleGraphics}
        title={
          graphics.choice === "auto"
            ? `화질 자동: 지금 ${QUALITY_LABEL[graphics.level]}. 누르면 높음으로 고정`
            : "화질: 자동 → 높음 → 보통 → 낮음"
        }
      >
        화질 {QUALITY_LABEL[graphics.choice]}
      </button>
    </div>
  );
}
