"use client";
import { useEffect, useRef, useState } from "react";
import { loadCareer, settleSaved } from "@/client/careerSave";
import { gameMinutes } from "@/client/format";
import { type EndlessRecord, hoursMinutes, submitRun } from "@/client/records";
import { newSeed, useGame } from "@/client/store";
import { markTutorialDone } from "@/client/tutorial";
import { type CareerProfile, type ShiftPay, airportRank, planShift } from "@/sim/career";
import { GRADE_LABEL } from "@/sim/evaluation";
import type { Evaluation } from "@/sim/types";
import { won } from "./CareerPanel";

/** Verdict sign: yellow for a win, red for a loss, black when an endless run is over. */
const SIGN = { won: "sign-go", lost: "sign-stop", over: "sign-location" } as const;

export function ResultOverlay() {
  const session = useGame((s) => s.snapshot?.session ?? null);
  const stats = useGame((s) => s.snapshot?.stats ?? null);
  const time = useGame((s) => s.snapshot?.time ?? 0);
  const setup = useGame((s) => s.setup);
  // Just after a restart the previous session's result is still on screen: it is not this setup's.
  const current = useGame((s) => s.snapshotSetup === s.setup);
  const restart = useGame((s) => s.restart);
  const returnToMenu = useGame((s) => s.returnToMenu);
  const start = useGame((s) => s.start);
  const [record, setRecord] = useState<{ previous: EndlessRecord | null; isBest: boolean } | null>(null);
  const [payout, setPayout] = useState<{ pay: ShiftPay | null; profile: CareerProfile } | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const result = current ? (session?.result ?? null) : null;

  const decided = result !== null;
  const recordedFor = useRef<unknown>(null);

  // A new run clears the last one's record and pay.
  const [wasDecided, setWasDecided] = useState(decided);
  if (decided !== wasDecided) {
    setWasDecided(decided);
    if (!decided) {
      setRecord(null);
      setPayout(null);
    }
  }

  // An endless run is recorded once, when it ends; a career shift is paid once.
  useEffect(() => {
    if (!decided) return;
    first.current?.focus();
    const st = useGame.getState().snapshot;
    if (!st || !setup || recordedFor.current === setup) return;
    recordedFor.current = setup;
    let live = true;
    if (setup.mode === "tutorial") {
      if (st.session.result?.outcome === "won") void markTutorialDone();
    } else if (setup.mode === "endless") {
      void submitRun({ movements: st.stats.completedMovements, minutes: gameMinutes(st.time), score: st.stats.score }).then(
        (r) => live && setRecord(r),
      );
    } else if (setup.mode === "career" && st.session.evaluation) {
      const plan = setup.plan;
      void settleSaved(plan, st.session.evaluation, st.stats)
        .then(async (r) => r ?? { pay: null, profile: await loadCareer(plan.seed) })
        .then((r) => live && setPayout({ pay: r.pay, profile: r.profile }));
    }
    return () => {
      live = false;
    };
  }, [decided, setup]);

  const nextShift = () => {
    if (!payout) return;
    const p = payout.profile;
    start({ mode: "career", seed: newSeed(), plan: planShift(p), facilities: [...p.facilities] });
  };
  const career = setup?.mode === "career";
  // After the tutorial the way on is the menu, not another lap.
  const learned = setup?.mode === "tutorial" && result?.outcome === "won";

  if (!session || !result || !stats) return null;
  const onTime = stats.completedMovements > 0 ? Math.round((stats.onTimeMovements / stats.completedMovements) * 100) : null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className="overlay-card result">
        <h2 id="result-title" className={`sign result-sign ${SIGN[result.outcome]}`}>
          {result.title}
        </h2>
        <p className="result-reason">{result.reason}</p>

        {session.evaluation && <EvaluationCard evaluation={session.evaluation} />}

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

        {career && <Payout payout={payout} />}

        <div className="overlay-actions row">
          {career ? (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={nextShift} disabled={!payout}>
                {payout ? `${planShift(payout.profile).day}일차 근무` : "정산 중…"}
              </button>
              <button type="button" className="sign sign-location" onClick={returnToMenu}>
                시설 공사·메뉴
              </button>
            </>
          ) : learned ? (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={returnToMenu}>
                모드 선택으로
              </button>
              <button type="button" className="sign sign-location" onClick={restart}>
                한 번 더
              </button>
            </>
          ) : (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={restart}>
                다시 하기
              </button>
              <button type="button" className="sign sign-location" onClick={returnToMenu}>
                모드 선택으로
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The controller's grade, and the four parts it comes from. */
function EvaluationCard({ evaluation }: { evaluation: Evaluation }) {
  return (
    <section className="evaluation" aria-label={`관제 평가 ${evaluation.grade}등급, ${evaluation.total}점`}>
      <div className={`grade-sign grade-${evaluation.grade}`}>
        <b>{evaluation.grade}</b>
        <span>{GRADE_LABEL[evaluation.grade]}</span>
      </div>
      <ul className="eval-parts">
        {evaluation.parts.map((p) => (
          <li key={p.key}>
            <span>{p.label}</span>
            <span className="eval-bar" aria-hidden>
              <span style={{ width: `${p.score}%` }} />
            </span>
            <b>{p.score}</b>
            <span className="eval-note">{p.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Payout({ payout }: { payout: { pay: ShiftPay | null; profile: CareerProfile } | null }) {
  if (!payout) return <p className="result-record">근무를 정산하는 중…</p>;
  const { pay, profile } = payout;
  return (
    <section className="payout" aria-label="근무 정산">
      {pay ? (
        <dl>
          <div>
            <dt>등급 수당</dt>
            <dd>{won(pay.base)}</dd>
          </div>
          <div>
            <dt>처리 편수 수당</dt>
            <dd>{won(pay.movements)}</dd>
          </div>
          {pay.fines > 0 && (
            <div className="fine">
              <dt>사고·위반 벌금</dt>
              <dd>−{won(pay.fines)}</dd>
            </div>
          )}
          <div className="sum">
            <dt>이번 근무</dt>
            <dd>{won(pay.total)}</dd>
          </div>
        </dl>
      ) : (
        <p className="result-reason">이 근무는 이미 정산됐습니다.</p>
      )}
      <p className="payout-funds">
        보유 예산 <b>{won(profile.funds)}</b>, {airportRank(profile.facilities).name}
      </p>
    </section>
  );
}
