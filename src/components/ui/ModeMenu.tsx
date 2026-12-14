"use client";
import { useEffect, useState } from "react";
import { loadCareer, resetCareer, saveCareer } from "@/client/careerSave";
import { type EndlessRecord, hoursMinutes, loadBest } from "@/client/records";
import { newSeed, useGame } from "@/client/store";
import { tutorialDone } from "@/client/tutorial";
import { type CareerProfile, planShift } from "@/sim/career";
import { DEFAULT_SANDBOX, SCENARIOS, type SandboxSettings, type ScenarioId } from "@/sim/modes";
import type { ModeId, WeatherKind } from "@/sim/types";
import { WEATHER_LABEL } from "@/sim/weather";
import { CareerPanel } from "./CareerPanel";

/**
 * The mode menu is a cluster of airfield signs over the live field. Yellow
 * direction signs point to the modes; the chosen one turns into a black
 * location sign, the "you are here" of an airfield.
 */
const MODES: Array<{ id: ModeId; title: string; arrow: string; line: string }> = [
  { id: "tutorial", title: "튜토리얼", arrow: "↙", line: "착륙 한 대, 이륙 한 대로 관제를 배웁니다." },
  { id: "endless", title: "무한 관제", arrow: "↖", line: "교통량이 계속 늘어납니다. 얼마나 버틸 수 있을까요?" },
  { id: "career", title: "커리어", arrow: "↑", line: "지방 공항에서 시작해 국제공항으로 키웁니다." },
  { id: "scenario", title: "시나리오", arrow: "←", line: "정해진 상황과 목표, 제한 시간." },
  { id: "sandbox", title: "샌드박스", arrow: "→", line: "시각·날씨·교통량을 직접 정합니다." },
  { id: "observe", title: "관찰", arrow: "↗", line: "자동 관제가 공항을 운영합니다." },
];

const HOURS: Array<{ hour: number; label: string }> = [
  { hour: 5, label: "새벽 5시" },
  { hour: 8, label: "아침 8시" },
  { hour: 13, label: "낮 1시" },
  { hour: 18, label: "저녁 6시" },
  { hour: 22, label: "밤 10시" },
];

const WEATHERS: WeatherKind[] = ["CLEAR", "CLOUDY", "RAIN", "FOG", "STORM", "SNOW"];

const DENSITIES: Array<{ value: number; label: string }> = [
  { value: 0.6, label: "한산" },
  { value: 1, label: "보통" },
  { value: 1.5, label: "혼잡" },
  { value: 2, label: "최대" },
];

function goalText(g: (typeof SCENARIOS)[number]["goals"][number]): string {
  switch (g.kind) {
    case "movements":
      return `${g.min}편 이상 처리`;
    case "maxIncidents":
      return g.max === 0 ? "사고·위반 없이" : `사고·위반 ${g.max}회 이하`;
    case "onTime":
      return `정시율 ${Math.round(g.min * 100)}% 이상`;
    case "emergencies":
      return `비상기 ${g.min}대를 제한 시간 안에 착륙`;
  }
}

function durationText(min: number): string {
  return hoursMinutes(min);
}

function pad(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

export function ModeMenu() {
  const start = useGame((s) => s.start);
  const [mode, setMode] = useState<ModeId>(() => useGame.getState().lastMode ?? "endless");
  // null until the save has been read.
  const [learned, setLearned] = useState<boolean | null>(null);
  const [picked, setPicked] = useState(false);
  const [scenario, setScenario] = useState<ScenarioId>("snow");
  const [sandbox, setSandbox] = useState<SandboxSettings>(DEFAULT_SANDBOX);
  const [observeHour, setObserveHour] = useState(8);
  const [best, setBest] = useState<EndlessRecord | null>(null);
  const [career, setCareer] = useState<CareerProfile | null>(null);

  useEffect(() => {
    let live = true;
    void loadBest().then((r) => live && setBest(r));
    void loadCareer(newSeed()).then((p) => live && setCareer(p));
    void tutorialDone().then((done) => live && setLearned(done));
    return () => {
      live = false;
    };
  }, []);

  // Someone who has never finished the tutorial and hasn't played yet this visit lands on it.
  const firstVisit = learned === false && !picked && useGame.getState().lastMode === null;
  const shown: ModeId = firstVisit ? "tutorial" : mode;
  const choose = (m: ModeId) => {
    setPicked(true);
    setMode(m);
  };

  const changeCareer = (p: CareerProfile) => {
    setCareer(p);
    void saveCareer(p);
  };

  const sc = SCENARIOS.find((s) => s.id === scenario)!;
  const patch = (p: Partial<SandboxSettings>) => setSandbox((s) => ({ ...s, ...p }));

  const go = () => {
    const seed = newSeed();
    const mode = shown;
    if (mode === "tutorial") start({ mode, seed });
    else if (mode === "endless") start({ mode, seed });
    else if (mode === "scenario") start({ mode, seed, scenario });
    else if (mode === "sandbox") start({ mode, seed, sandbox });
    else if (mode === "career") {
      if (!career) return;
      // Saved before the shift, so a new career exists on disk once it has been played.
      void saveCareer(career);
      start({ mode, seed, plan: planShift(career), facilities: [...career.facilities] });
    } else start({ mode, seed, startHour: observeHour });
  };

  return (
    <div className="menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <div className="menu-side">
        <header className="menu-head">
          <h1 id="menu-title" className="menu-title">
            AIRPORT <b>24H</b>
          </h1>
          <p className="menu-lede">활주로 하나, 게이트 네 개. 착륙부터 이륙까지 공항의 하루를 관제하세요.</p>
        </header>

        <nav className="msigns" aria-label="게임 모드">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`msign${m.id === shown ? " here" : ""}`}
              aria-pressed={m.id === shown}
              onClick={() => choose(m.id)}
            >
              <span className="msign-arrow" aria-hidden>
                {m.arrow}
              </span>
              <span className="msign-title">
                {m.title}
                {m.id === "tutorial" && learned === false && <span className="msign-new">처음이라면</span>}
              </span>
              <span className="msign-line">{m.line}</span>
            </button>
          ))}
        </nav>
      </div>

      <section className="menu-detail" aria-label={`${MODES.find((m) => m.id === shown)!.title} 설정`}>
        {shown === "tutorial" && (
          <>
            <h2>튜토리얼</h2>
            <p>
              맑은 오전, 착륙기 한 대와 게이트에서 출발을 준비하는 항공기 한 대뿐입니다. 화면 아래쪽 안내 카드를
              따라 지시를 내리면 됩니다. 다음에 누를 곳은 노란 테두리로 깜빡입니다.
            </p>
            <ol className="goals-list tutorial-steps" aria-label="배우는 순서">
              <li>착륙 허가</li>
              <li>게이트 배정</li>
              <li>푸시백 승인</li>
              <li>활주로까지 지상 유도</li>
              <li>활주로 진입과 이륙 허가</li>
            </ol>
            <p className="menu-note">몇 분이면 끝납니다. 점수와 기록은 남지 않습니다.</p>
          </>
        )}

        {shown === "endless" && (
          <>
            <h2>무한 관제</h2>
            <p>
              아침 6시에 문을 엽니다. 한 시간마다 들어오고 나가는 비행기가 늘어나고, 날씨와 돌발 상황도 이어집니다.
            </p>
            <p>
              사고·위반이 <b>3회</b> 쌓이거나 충돌이 한 번이라도 나면 끝납니다.
            </p>
            <div className="menu-record">
              {best ? (
                <>
                  <span>최고 기록</span>
                  <b>{best.movements}편</b>
                  <span>
                    {hoursMinutes(best.minutes)} 운영, {best.score}점
                  </span>
                </>
              ) : (
                <span>아직 기록이 없습니다. 첫 기록을 세워 보세요.</span>
              )}
            </div>
          </>
        )}

        {shown === "scenario" && (
          <>
            <h2>시나리오</h2>
            <ul className="scenarios" role="radiogroup" aria-label="시나리오">
              {SCENARIOS.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={s.id === scenario}
                    className={`scenario${s.id === scenario ? " on" : ""}`}
                    onClick={() => setScenario(s.id)}
                  >
                    <span className="scenario-title">{s.title}</span>
                    <span className="scenario-meta">
                      <span>{pad(s.startHour)}</span>
                      <span>{WEATHER_LABEL[s.weather]}</span>
                      <span>{durationText(s.duration)}</span>
                    </span>
                    <span className="scenario-brief">{s.brief}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="scenario-detail">{sc.detail}</p>
            <ul className="goals-list" aria-label="목표">
              {sc.goals.map((g) => (
                <li key={g.kind}>{goalText(g)}</li>
              ))}
            </ul>
          </>
        )}

        {shown === "sandbox" && (
          <>
            <h2>샌드박스</h2>
            <fieldset className="field">
              <legend>시작 시각</legend>
              <div className="seg">
                {HOURS.map((h) => (
                  <button
                    key={h.hour}
                    type="button"
                    aria-pressed={sandbox.startHour === h.hour}
                    className={sandbox.startHour === h.hour ? "on" : ""}
                    onClick={() => patch({ startHour: h.hour })}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>날씨</legend>
              <div className="seg">
                {WEATHERS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={sandbox.weather === w}
                    className={sandbox.weather === w ? "on" : ""}
                    onClick={() => patch({ weather: w })}
                  >
                    {WEATHER_LABEL[w]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>교통량</legend>
              <div className="seg">
                {DENSITIES.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={sandbox.density === d.value}
                    className={sandbox.density === d.value ? "on" : ""}
                    onClick={() => patch({ density: d.value })}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={sandbox.weatherChanges}
                  onChange={(e) => patch({ weatherChanges: e.target.checked })}
                />
                날씨가 저절로 바뀜
              </label>
              <label>
                <input type="checkbox" checked={sandbox.events} onChange={(e) => patch({ events: e.target.checked })} />
                돌발 상황 (비상기, 고장, 활주로 점검 등)
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={sandbox.autopilot}
                  onChange={(e) => patch({ autopilot: e.target.checked })}
                />
                자동 관제를 켠 채로 시작
              </label>
            </div>
            <p className="menu-note">게임 중에도 날씨와 돌발 상황을 직접 일으킬 수 있습니다. 점수와 기록은 남지 않습니다.</p>
          </>
        )}

        {shown === "career" &&
          (career ? (
            <CareerPanel
              profile={career}
              onChange={changeCareer}
              onReset={() => void resetCareer(newSeed()).then(setCareer)}
            />
          ) : (
            <p>저장된 커리어를 불러오는 중…</p>
          ))}

        {shown === "observe" && (
          <>
            <h2>관찰</h2>
            <p>
              자동 관제가 착륙 순서, 게이트, 푸시백, 이륙까지 모두 처리합니다. 항공기를 눌러 정보를 보거나, 관제탑과
              추적 카메라로 공항을 둘러보세요.
            </p>
            <fieldset className="field">
              <legend>시작 시각</legend>
              <div className="seg">
                {HOURS.map((h) => (
                  <button
                    key={h.hour}
                    type="button"
                    aria-pressed={observeHour === h.hour}
                    className={observeHour === h.hour ? "on" : ""}
                    onClick={() => setObserveHour(h.hour)}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}

        <button
          type="button"
          className="sign sign-go menu-start"
          onClick={go}
          disabled={shown === "career" && !career}
        >
          <span>
            {shown === "tutorial"
              ? "튜토리얼 시작"
              : shown === "observe"
              ? "관찰 시작"
              : shown === "scenario"
                ? `${sc.title} 시작`
                : shown === "career"
                  ? `${career ? planShift(career).day : 1}일차 근무 시작`
                  : "관제 시작"}
          </span>
          <span aria-hidden>→</span>
        </button>
      </section>
    </div>
  );
}
