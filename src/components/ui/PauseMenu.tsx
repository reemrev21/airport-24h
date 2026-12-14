"use client";
import { useEffect, useRef } from "react";
import { useGame } from "@/client/store";
import { MODE_TITLE } from "@/sim/modes";
import { SettingsToggles } from "./TopBar";

export function PauseMenu() {
  const open = useGame((s) => s.menuOpen);
  const session = useGame((s) => s.snapshot?.session ?? null);
  const closeMenu = useGame((s) => s.closeMenu);
  const restart = useGame((s) => s.restart);
  const returnToMenu = useGame((s) => s.returnToMenu);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  if (!open || !session) return null;
  const sub = session.mode === "scenario" ? session.title : MODE_TITLE[session.mode];

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="overlay-card">
        <h2 id="pause-title" className="overlay-title">
          일시정지
        </h2>
        <p className="overlay-sub">{sub}</p>
        <div className="overlay-actions">
          <button ref={first} type="button" className="sign sign-go" onClick={closeMenu}>
            계속하기
          </button>
          <button type="button" className="sign sign-location" onClick={restart}>
            처음부터 다시
          </button>
          <button type="button" className="sign sign-location" onClick={returnToMenu}>
            모드 선택으로
          </button>
        </div>
        <SettingsToggles className="speed overlay-settings" />
        <p className="overlay-note">다시 시작하거나 모드 선택으로 나가면 지금 진행은 사라집니다.</p>
      </div>
    </div>
  );
}
