"use client";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { gameMinutes, simClock } from "@/client/format";
import { type EndlessRecord, loadBest } from "@/client/records";
import { useGame } from "@/client/store";
import type { RandomEventKind } from "@/sim/engine";
import type { WeatherKind } from "@/sim/types";
import { WEATHER_LABEL } from "@/sim/weather";
import { TutorialCoach } from "./TutorialCoach";

const WEATHERS: WeatherKind[] = ["CLEAR", "CLOUDY", "RAIN", "FOG", "STORM", "SNOW"];

const EVENTS: Array<{ kind: RandomEventKind; label: string }> = [
  { kind: "FUEL_EMERGENCY", label: "연료 비상" },
  { kind: "ENGINE_FAILURE", label: "엔진 고장" },
  { kind: "BIRD_STRIKE", label: "조류 충돌" },
  { kind: "RUNWAY_INSPECTION", label: "활주로 점검" },
  { kind: "STRONG_WIND", label: "서풍 강풍" },
  { kind: "GATE_FAILURE", label: "탑승교 고장" },
  { kind: "MAINTENANCE", label: "정비 지연" },
  { kind: "ORIGIN_DELAY", label: "출발지 지연" },
  { kind: "DIVERSION", label: "회항기 유입" },
];

/** What the session is about: goals and time, strikes, or the sandbox tools. */
export function SessionHud() {
  const s = useGame(
    useShallow((st) => ({
      session: st.snapshot?.session ?? null,
      time: st.snapshot?.time ?? 0,
      weather: st.snapshot?.weather.kind ?? "CLEAR",
      moves: st.snapshot?.stats.completedMovements ?? 0,
      // A restart gets a new seed, and with it a fresh coach.
      seed: st.setup?.seed ?? 0,
    })),
  );
  const session = s.session;
  if (!session || session.result) return null;

  if (session.mode === "tutorial") return <TutorialCoach key={s.seed} />;
  if (session.mode === "observe") {
    return (
      <aside className="hud hud-observe" aria-label="관찰 모드">
        <span className="hud-badge">자동 관제</span>
        <span>관찰 중입니다. 항공기를 눌러 정보를 볼 수 있습니다.</span>
      </aside>
    );
  }
  if (session.mode === "sandbox") return <SandboxTools autopilot={session.autopilot} weather={s.weather} />;
  if (session.mode === "endless") return <EndlessHud used={session.strikes?.used ?? 0} max={session.strikes?.max ?? 3} moves={s.moves} />;

  const left = session.endsAt !== null ? Math.max(0, gameMinutes(session.endsAt - s.time)) : null;
  return (
    <aside className="hud" aria-label={session.mode === "career" ? "근무 목표" : "시나리오 목표"}>
      <header className="hud-head">
        <h2>{session.title}</h2>
        {left !== null && session.endsAt !== null && (
          <span className={`hud-clock${left <= 15 ? " urgent" : ""}`} title={`${simClock(session.endsAt)}에 끝납니다`}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} 남음
          </span>
        )}
      </header>
      <ul className="goal-rows compact">
        {session.goals.map((g) => (
          <li key={g.label} className={`goal-${g.state}`}>
            <span className="goal-mark" aria-hidden>
              {g.state === "met" ? "✓" : g.state === "failed" ? "✕" : "·"}
            </span>
            <span>{g.label}</span>
            <b>{g.value}</b>
            <span className="goal-target">{g.target}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function EndlessHud({ used, max, moves }: { used: number; max: number; moves: number }) {
  const [best, setBest] = useState<EndlessRecord | null>(null);
  useEffect(() => {
    let live = true;
    void loadBest().then((r) => live && setBest(r));
    return () => {
      live = false;
    };
  }, []);
  return (
    <aside className="hud" aria-label="무한 관제">
      <header className="hud-head">
        <h2>무한 관제</h2>
        <span className="strikes" aria-label={`사고·위반 ${used}회, ${max}회면 종료`}>
          {Array.from({ length: max }, (_, i) => (
            <span key={i} className={i < used ? "strike used" : "strike"} />
          ))}
        </span>
      </header>
      <p className="hud-line">
        {best ? (
          <>
            최고 기록 <b>{best.movements}편</b>
            {moves > best.movements ? " — 경신 중" : ` — ${best.movements - moves}편 남음`}
          </>
        ) : (
          "사고·위반 3회면 끝납니다."
        )}
      </p>
    </aside>
  );
}

function SandboxTools({ autopilot, weather }: { autopilot: boolean; weather: WeatherKind }) {
  const setAutopilot = useGame((s) => s.setAutopilot);
  const inject = useGame((s) => s.inject);
  const [open, setOpen] = useState(true);
  return (
    <aside className="hud hud-tools" aria-label="샌드박스 도구">
      <header className="hud-head">
        <h2>샌드박스</h2>
        <button type="button" className="hud-fold" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "접기" : "도구"}
        </button>
      </header>
      {open && (
        <>
          <label className="hud-switch">
            <input type="checkbox" checked={autopilot} onChange={(e) => setAutopilot(e.target.checked)} />
            자동 관제
          </label>
          <div className="hud-group" role="group" aria-label="날씨 바꾸기">
            <span className="hud-label">날씨</span>
            <div className="seg small">
              {WEATHERS.map((w) => (
                <button
                  key={w}
                  type="button"
                  className={weather === w ? "on" : ""}
                  aria-pressed={weather === w}
                  onClick={() => inject({ weather: w })}
                >
                  {WEATHER_LABEL[w]}
                </button>
              ))}
            </div>
          </div>
          <div className="hud-group" role="group" aria-label="돌발 상황 일으키기">
            <span className="hud-label">돌발 상황</span>
            <div className="chips">
              {EVENTS.map((e) => (
                <button key={e.kind} type="button" onClick={() => inject({ event: e.kind })}>
                  {e.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
