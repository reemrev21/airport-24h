"use client";
import { useEffect, useRef, useState } from "react";
import { gameMinutes } from "@/client/format";
import { type EndlessRecord, hoursMinutes, submitRun } from "@/client/records";
import { useGame } from "@/client/store";

/** Verdict sign: yellow for a win, red for a loss, black when an endless run is over. */
const SIGN = { won: "sign-go", lost: "sign-stop", over: "sign-location" } as const;

export function ResultOverlay() {
  const session = useGame((s) => s.snapshot?.session ?? null);
  const stats = useGame((s) => s.snapshot?.stats ?? null);
  const time = useGame((s) => s.snapshot?.time ?? 0);
  const setup = useGame((s) => s.setup);
  const restart = useGame((s) => s.restart);
  const returnToMenu = useGame((s) => s.returnToMenu);
  const [record, setRecord] = useState<{ previous: EndlessRecord | null; isBest: boolean } | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const result = session?.result ?? null;

  const decided = result !== null;
  const recordedFor = useRef<unknown>(null);

  // An endless run is recorded once, when it ends.
  useEffect(() => {
    if (!decided) {
      setRecord(null);
      return;
    }
    first.current?.focus();
    const st = useGame.getState().snapshot;
    if (!st || st.session.mode !== "endless" || recordedFor.current === setup) return;
    recordedFor.current = setup;
    setRecord(
      submitRun({ movements: st.stats.completedMovements, minutes: gameMinutes(st.time), score: st.stats.score }),
    );
  }, [decided, setup]);

  if (!session || !result || !stats) return null;
  const onTime = stats.completedMovements > 0 ? Math.round((stats.onTimeMovements / stats.completedMovements) * 100) : null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className="overlay-card result">
        <h2 id="result-title" className={`sign result-sign ${SIGN[result.outcome]}`}>
          {result.title}
        </h2>
        <p className="result-reason">{result.reason}</p>

        {session.goals.length > 0 && session.mode === "scenario" && (
          <ul className="goal-rows" aria-label="목표">
            {session.goals.map((g) => (
              <li key={g.label} className={`goal-${g.state}`}>
                <span className="goal-mark" aria-hidden>
                  {g.state === "met" ? "✓" : g.state === "failed" ? "✕" : "·"}
                </span>
                <span>{g.label}</span>
                <b>{g.value}</b>
                <span className="goal-target">목표 {g.target}</span>
              </li>
            ))}
          </ul>
        )}

        <dl className="result-stats">
          <div>
            <dt>운영 시간</dt>
            <dd>{hoursMinutes(gameMinutes(time))}</dd>
          </div>
          <div>
            <dt>처리 편수</dt>
            <dd>{stats.completedMovements}</dd>
          </div>
          <div>
            <dt>정시율</dt>
            <dd>{onTime === null ? "–" : `${onTime}%`}</dd>
          </div>
          <div>
            <dt>점수</dt>
            <dd>{stats.score}</dd>
          </div>
        </dl>

        {record && (
          <p className="result-record">
            {record.isBest
              ? record.previous
                ? `최고 기록 경신 — 이전 ${record.previous.movements}편`
                : "첫 기록이 저장됐습니다."
              : `최고 기록 ${record.previous!.movements}편 (${hoursMinutes(record.previous!.minutes)} 운영)`}
          </p>
        )}

        <div className="overlay-actions row">
          <button ref={first} type="button" className="sign sign-go" onClick={restart}>
            다시 하기
          </button>
          <button type="button" className="sign sign-location" onClick={returnToMenu}>
            모드 선택으로
          </button>
        </div>
      </div>
    </div>
  );
}
