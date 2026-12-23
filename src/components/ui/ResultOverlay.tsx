"use client";
import { useEffect, useRef, useState } from "react";
import { adviceFor } from "@/client/advice";
import { loadCareer, settleSaved } from "@/client/careerSave";
import { figure, gameMinutes, percent } from "@/client/format";
import { leavePlay } from "@/client/address";
import { useT } from "@/client/lang";
import { type EndlessRecord, hoursMinutes, submitRun } from "@/client/records";
import { newSeed, useGame } from "@/client/store";
import { markTutorialDone } from "@/client/tutorial";
import { report } from "@/client/report";
import { share } from "@/client/share";
import { sitePage } from "@/client/bundle";
import { useFocusTrap } from "@/client/useFocusTrap";
import { gamePath } from "@/i18n/paths";
import { type CareerProfile, type ShiftPay, airportRank, planShift } from "@/sim/career";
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
  const toMenu = useGame((s) => s.returnToMenu);
  // Out the way the game was come into: a step back in the browser's history.
  const returnToMenu = () => leavePlay(toMenu);
  const start = useGame((s) => s.start);
  const guideOpen = useGame((s) => s.guideOpen);
  const openGuide = useGame((s) => s.openGuide);
  const [record, setRecord] = useState<{ previous: EndlessRecord | null; isBest: boolean } | null>(null);
  const [payout, setPayout] = useState<{ pay: ShiftPay | null; profile: CareerProfile } | null>(null);
  const [told, setTold] = useState<"copied" | "failed" | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const t = useT();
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
      setTold(null);
    }
  }

  // An endless run is recorded once, when it ends; a career shift is paid once.
  useEffect(() => {
    if (!decided) return;
    const st = useGame.getState().snapshot;
    if (!st || !setup || recordedFor.current === setup) return;
    recordedFor.current = setup;
    report("finish", {
      mode: setup.mode,
      outcome: st.session.result?.outcome ?? null,
      movements: st.stats.completedMovements,
      minutes: Math.round(gameMinutes(st.time)),
    });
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
  // The guide opens over this card and keeps Tab to itself meanwhile.
  useFocusTrap(card, decided && !guideOpen, first);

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
  // A failed scenario gets no grade: an "A" next to the verdict would contradict it.
  const graded = !(session.mode === "scenario" && result.outcome === "lost");
  const advice = adviceFor(stats, session.mode);
  const duty = t.w(hoursMinutes(gameMinutes(time)));

  /** The run in a line or two, with the address of the mode it was played in. */
  const shareResult = async () => {
    const pair = (label: string, value: string) => t("ui.share.pair", { label, value });
    const figures = [
      pair(t("ui.result.time"), duty),
      pair(t("ui.result.movements"), figure(t, stats.completedMovements)),
      ...(onTime === null ? [] : [pair(t("ui.top.onTime"), percent(t, onTime))]),
      pair(t("ui.top.score"), figure(t, stats.score)),
    ];
    const lines = [
      t("ui.share.title", { mode: t(`mode.title.${session.mode}`) }),
      ...(session.evaluation && graded
        ? [t("ui.result.evaluation", { grade: session.evaluation.grade, total: session.evaluation.total })]
        : []),
      figures.join(" / "),
    ];
    // A scenario is shared by its own address, so the link opens on the one that was played.
    const setup = useGame.getState().setup;
    const scenario = setup?.mode === "scenario" ? setup.scenario : null;
    const done = await share(lines.join("\n"), new URL(sitePage(gamePath(t.lang, session.mode, scenario)), location.href).href);
    setTold(done === "copied" || done === "failed" ? done : null);
    if (done !== "cancelled") report("share", { mode: session.mode, how: done });
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div ref={card} className="overlay-card result">
        <h2 id="result-title" className={`sign result-sign ${SIGN[result.outcome]}`}>
          {t.w(result.title)}
        </h2>
        <p className="result-reason">{t.w(result.reason)}</p>

        {session.evaluation && <EvaluationCard evaluation={session.evaluation} graded={graded} />}

        {session.goals.length > 0 && session.mode === "scenario" && (
          <ul className="goal-rows" aria-label={t("ui.result.goals")}>
            {session.goals.map((g) => (
              <li key={g.id} className={`goal-${g.state}`}>
                <span className="goal-mark" aria-hidden>
                  {g.state === "met" ? "✓" : g.state === "failed" ? "✕" : "·"}
                </span>
                <span>{t.w(g.label)}</span>
                <b>{t.w(g.value)}</b>
                <span className="goal-target">{t("ui.result.target", { target: g.target })}</span>
              </li>
            ))}
          </ul>
        )}

        <dl className="result-stats">
          <div>
            <dt>{t("ui.result.time")}</dt>
            <dd>{duty}</dd>
          </div>
          <div>
            <dt>{t("ui.result.movements")}</dt>
            <dd>{stats.completedMovements}</dd>
          </div>
          <div>
            <dt>{t("ui.top.onTime")}</dt>
            <dd>{onTime === null ? "–" : percent(t, onTime)}</dd>
          </div>
          <div>
            <dt>{t("ui.top.score")}</dt>
            <dd>{figure(t, stats.score)}</dd>
          </div>
        </dl>

        {record && (
          <p className="result-record">
            {record.isBest
              ? record.previous
                ? t("ui.result.newBest", { n: record.previous.movements })
                : t("ui.result.firstRecord")
              : t("ui.result.best", { n: record.previous!.movements, time: hoursMinutes(record.previous!.minutes) })}
          </p>
        )}

        {session.mode !== "tutorial" && (
          <p className="result-share">
            <button type="button" className="link-button" onClick={shareResult}>
              {t("ui.result.share")}
            </button>
            <span role="status">{told && t(told === "copied" ? "ui.result.copied" : "ui.result.copyFailed")}</span>
          </p>
        )}

        {advice && (
          <aside className="result-advice">
            <h3>{t("advice.title")}</h3>
            <p>{t(`advice.${advice}`)}</p>
            <button type="button" className="link-button" onClick={openGuide}>
              {t("advice.more")}
            </button>
          </aside>
        )}

        {career && <Payout payout={payout} />}

        <div className="overlay-actions row">
          {career ? (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={nextShift} disabled={!payout}>
                {payout ? t("ui.result.nextShift", { day: planShift(payout.profile).day }) : t("ui.result.settling")}
              </button>
              <button type="button" className="sign sign-location" onClick={returnToMenu}>
                {t("ui.result.worksMenu")}
              </button>
            </>
          ) : learned ? (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={returnToMenu}>
                {t("ui.result.toModes")}
              </button>
              <button type="button" className="sign sign-location" onClick={restart}>
                {t("ui.result.again")}
              </button>
            </>
          ) : (
            <>
              <button ref={first} type="button" className="sign sign-go" onClick={restart}>
                {t("ui.result.retry")}
              </button>
              <button type="button" className="sign sign-location" onClick={returnToMenu}>
                {t("ui.result.toModes")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The controller's grade (unless `graded` is off), and the four parts it comes from. */
function EvaluationCard({ evaluation, graded }: { evaluation: Evaluation; graded: boolean }) {
  const t = useT();
  return (
    <section
      className={graded ? "evaluation" : "evaluation ungraded"}
      aria-label={graded ? t("ui.result.evaluation", { grade: evaluation.grade, total: evaluation.total }) : undefined}
    >
      {graded && (
        <div className={`grade-sign grade-${evaluation.grade}`}>
          <b>{evaluation.grade}</b>
          <span>{t(`sim.grade.${evaluation.grade}`)}</span>
        </div>
      )}
      <ul className="eval-parts">
        {evaluation.parts.map((p) => (
          <li key={p.key}>
            <span>{t(`ui.eval.${p.key}`)}</span>
            <span className="eval-bar" aria-hidden>
              <span style={{ width: `${p.score}%` }} />
            </span>
            <b>{p.score}</b>
            <span className="eval-note">{t.w(p.note)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Payout({ payout }: { payout: { pay: ShiftPay | null; profile: CareerProfile } | null }) {
  const t = useT();
  if (!payout) return <p className="result-record">{t("ui.result.settlingShift")}</p>;
  const { pay, profile } = payout;
  return (
    <section className="payout" aria-label={t("ui.result.pay")}>
      {pay ? (
        <dl>
          <div>
            <dt>{t("ui.result.payGrade")}</dt>
            <dd>{won(t, pay.base)}</dd>
          </div>
          <div>
            <dt>{t("ui.result.payMovements")}</dt>
            <dd>{won(t, pay.movements)}</dd>
          </div>
          {pay.fines > 0 && (
            <div className="fine">
              <dt>{t("ui.result.fines")}</dt>
              <dd>−{won(t, pay.fines)}</dd>
            </div>
          )}
          <div className="sum">
            <dt>{t("ui.result.thisShift")}</dt>
            <dd>{won(t, pay.total)}</dd>
          </div>
        </dl>
      ) : (
        <p className="result-reason">{t("ui.result.alreadyPaid")}</p>
      )}
      <p className="payout-funds">
        {t("ui.result.fundsLeft")} <b>{won(t, profile.funds)}</b>, {t.w(airportRank(profile.facilities).name)}
      </p>
    </section>
  );
}
