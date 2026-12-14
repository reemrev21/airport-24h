"use client";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useGame } from "@/client/store";
import { COACH_STEPS, coachFocus, coachStep } from "@/client/tutorial";

/**
 * The tutorial's coach card. It sits where the session HUD goes and marks the
 * control to press next with a pulsing outline.
 */
export function TutorialCoach() {
  const [welcomed, setWelcomed] = useState(false);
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
    <aside className="hud coach" aria-label="튜토리얼" aria-live="polite">
      <ol className="coach-track" aria-label={`${total}단계 중 ${coach.number}단계`}>
        {COACH_STEPS.map((s, i) => (
          <li key={s} className={i + 1 < coach.number || coach.step === "done" ? "past" : i + 1 === coach.number ? "now" : undefined} />
        ))}
      </ol>
      <h2 className="coach-title">{coach.title}</h2>
      <p className="coach-body">{coach.body}</p>
      {coach.todo?.kind === "ack" && (
        <button type="button" className="sign sign-go coach-ack" onClick={() => setWelcomed(true)} autoFocus>
          시작하기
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
