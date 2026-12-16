"use client";
import { useRef } from "react";
import { leavePlay } from "@/client/address";
import { useT } from "@/client/lang";
import { LangPicker } from "./LangPicker";
import { ThemePicker } from "./ThemePicker";
import { useGame } from "@/client/store";
import { useFocusTrap } from "@/client/useFocusTrap";
import { SettingsToggles } from "./TopBar";

export function PauseMenu() {
  const open = useGame((s) => s.menuOpen);
  const session = useGame((s) => s.snapshot?.session ?? null);
  const closeMenu = useGame((s) => s.closeMenu);
  const restart = useGame((s) => s.restart);
  const toMenu = useGame((s) => s.returnToMenu);
  // Out the way the game was come into: a step back in the browser's history.
  const returnToMenu = () => leavePlay(toMenu);
  const leaveAsked = useGame((s) => s.leaveAsked);
  const guideOpen = useGame((s) => s.guideOpen);
  const openGuide = useGame((s) => s.openGuide);
  const first = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const t = useT();

  // The guide opens over this card and keeps Tab to itself meanwhile.
  useFocusTrap(card, open && session !== null && !guideOpen, first);

  if (!open || !session) return null;
  const sub = session.mode === "scenario" ? t.w(session.title) : t(`mode.title.${session.mode}`);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div ref={card} className="overlay-card">
        <h2 id="pause-title" className="overlay-title">
          {t(leaveAsked ? "ui.pause.leaveTitle" : "ui.pause.title")}
        </h2>
        <p className="overlay-sub">{sub}</p>
        {leaveAsked && (
          <p className="overlay-ask" role="status">
            {t("ui.pause.leaveAsk")}
          </p>
        )}
        <div className="overlay-actions">
          <button ref={first} type="button" className="sign sign-go" onClick={closeMenu}>
            {t("ui.pause.continue")}
          </button>
          <button type="button" className="sign sign-location" onClick={openGuide}>
            {t("guide.open")}
          </button>
          <button type="button" className="sign sign-location" onClick={restart}>
            {t("ui.pause.restart")}
          </button>
          <button type="button" className="sign sign-location" onClick={returnToMenu}>
            {t("ui.pause.toMenu")}
          </button>
        </div>
        <div className="overlay-prefs">
          <SettingsToggles className="speed overlay-settings" />
          <ThemePicker />
          <LangPicker />
        </div>
        <p className="overlay-note">{t("ui.pause.note")}</p>
      </div>
    </div>
  );
}
