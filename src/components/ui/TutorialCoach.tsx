"use client";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useT } from "@/client/lang";
import { useStackedLayout } from "@/client/stacked";
import { useGame } from "@/client/store";
import { COACH_STEPS, coachFocus, coachStep } from "@/client/tutorial";

/**
 * The tutorial's coach card. It sits where the session HUD goes and marks the
 * control to press next with a pulsing outline.
 */
export function TutorialCoach() {
  const [welcomed, setWelcomed] = useState(false);
  const t = useT();
  const stacked = useStackedLayout();
  const view = useGame(
    useShallow((s) => ({
      aircraft: s.snapshot?.aircraft ?? [],
      runway: s.snapshot?.runway ?? "09",
      selectedId: s.selectedId,
    })),
  );
  const coach = coachStep({ ...view, welcomed });
  const focus = coachFocus(coach.todo);
  const total = COACH_STEPS.length;
  const target = focus[0] ?? null;

  // On a small screen the control may sit off view in a scrolled rack or panel.
  useEffect(() => {
    if (target) document.querySelector(target)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [target]);

  return (
    <aside className="hud coach" aria-label={t("mode.title.tutorial")} aria-live="polite">
      <ol className="coach-track" aria-label={t("tut.coach.track", { total, n: coach.number })}>
        {COACH_STEPS.map((s, i) => (
          <li key={s} className={i + 1 < coach.number || coach.step === "done" ? "past" : i + 1 === coach.number ? "now" : undefined} />
        ))}
      </ol>
      <h2 className="coach-title">{t.w(coach.title)}</h2>
      <p className="coach-body">{t(coach.body.k, { ...coach.body.p, stacked: stacked ? 1 : 0 })}</p>
      {coach.todo?.kind === "ack" && (
        <button type="button" className="sign sign-go coach-ack" onClick={() => setWelcomed(true)} autoFocus>
          {t("tut.coach.start")}
        </button>
      )}
      {focus.length > 0 && <style>{focusCss(focus.join(", "))}</style>}
    </aside>
  );
}

/** Outlines the controls; the outline pulses unless motion is reduced. */
function focusCss(selector: string): string {
  return (
    `${selector} { outline: 3px solid var(--sign-yellow); outline-offset: 2px; }\n` +
    `@media (prefers-reduced-motion: no-preference) { ${selector} { animation: coach-pulse 1.3s ease-in-out infinite; } }`
  );
}
