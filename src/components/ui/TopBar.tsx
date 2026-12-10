"use client";
import { useShallow } from "zustand/react/shallow";
import { clock, simClock, weatherLine } from "@/client/format";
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
      weather: st.snapshot?.weather ?? null,
    })),
  );
  const setTimeScale = useGame((st) => st.setTimeScale);
  const togglePause = useGame((st) => st.togglePause);
  const st = s.stats;
  const onTime = st && st.completedMovements > 0 ? Math.round((st.onTimeMovements / st.completedMovements) * 100) : null;
  const incidents = st ? st.collisions + st.runwayIncursions + st.separationLosses + st.emergencyFailures : 0;
  const severe = s.weather && (s.weather.kind === "FOG" || s.weather.kind === "STORM" || s.weather.kind === "RAIN");
  const day = Math.floor(s.minutes / (24 * 60)) + 1;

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
        <div className={`metric-runway${s.closure ? " closed" : s.runwayBusy ? " busy" : ""}`} title={s.closure?.reason}>
          <dt>활주로 09</dt>
          <dd>{s.closure ? `폐쇄 ~${simClock(s.closure.until)}` : s.runwayBusy ? "사용 중" : "비어 있음"}</dd>
        </div>
      </dl>

      <div className="speed" role="group" aria-label="시뮬레이션 속도">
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
    </header>
  );
}
