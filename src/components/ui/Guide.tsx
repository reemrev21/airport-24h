"use client";
import { useRef } from "react";
import { COMMAND_LABEL } from "@/client/format";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { useFocusTrap } from "@/client/useFocusTrap";
import type { MsgKey } from "@/i18n/catalog";

/** One flight's steps, each with the sign the player presses for it (none for the turnaround). */
const FLOW: { text: MsgKey; sign: string | null; gate?: boolean }[] = [
  { text: "guide.flow.land", sign: COMMAND_LABEL.CLEAR_TO_LAND },
  { text: "guide.flow.gate", sign: COMMAND_LABEL.ASSIGN_GATE, gate: true },
  { text: "guide.flow.turnaround", sign: null },
  { text: "guide.flow.pushback", sign: COMMAND_LABEL.PUSHBACK },
  { text: "guide.flow.taxi", sign: COMMAND_LABEL.TAXI_TO_RUNWAY },
  { text: "guide.flow.takeoff", sign: COMMAND_LABEL.CLEARED_FOR_TAKEOFF },
];

const TIPS: MsgKey[] = ["guide.tips.pushback", "guide.tips.gate", "guide.tips.land", "guide.tips.flag", "guide.tips.pause"];
const SAFETY: MsgKey[] = ["guide.safety.runway", "guide.safety.goAround", "guide.safety.pushback", "guide.safety.mayday"];
const REAL: MsgKey[] = [
  "guide.real.team",
  "guide.real.radio",
  "guide.real.pilots",
  "guide.real.gates",
  "guide.real.punctuality",
  "guide.real.rules",
];

/** The controller's guide: what the job is, how on time is judged, and what to do first. */
export function Guide() {
  const open = useGame((s) => s.guideOpen);
  const close = useGame((s) => s.closeGuide);
  const card = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const t = useT();

  useFocusTrap(card, open, first);
  if (!open) return null;

  return (
    // Escape is the shell's: it closes the guide before anything behind it.
    <div className="overlay guide-overlay" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div ref={card} className="overlay-card guide">
        <header className="guide-head">
          <h2 id="guide-title" className="overlay-title">
            {t("guide.open")}
          </h2>
          <button ref={first} type="button" className="guide-close" onClick={close}>
            {t("guide.close")}
          </button>
        </header>
        <div className="guide-body">
          <p className="guide-lede">{t("guide.lede")}</p>

          <section className="guide-section">
            <h3>{t("guide.flow.title")}</h3>
            <ol className="guide-flow">
              {FLOW.map((f) => (
                <li key={f.text}>
                  <span
                    className={f.sign === null ? "guide-sign auto" : `guide-sign ${f.gate ? "sign-location" : "sign-go"}`}
                    aria-hidden
                  >
                    {f.sign ?? t("guide.flow.auto")}
                  </span>
                  <span>{t(f.text)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="guide-section">
            <h3>{t("guide.onTime.title")}</h3>
            <p>{t("guide.onTime.when")}</p>
            <p>{t("guide.onTime.grace")}</p>
          </section>

          <section className="guide-section">
            <h3>{t("guide.tips.title")}</h3>
            <ul className="guide-list">
              {TIPS.map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </section>

          <section className="guide-section">
            <h3>{t("guide.safety.title")}</h3>
            <ul className="guide-list">
              {SAFETY.map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </section>

          <section className="guide-section guide-real">
            <h3>{t("guide.real.title")}</h3>
            <ul className="guide-list">
              {REAL.map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
