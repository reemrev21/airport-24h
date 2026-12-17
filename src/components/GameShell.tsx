"use client";
import dynamic from "next/dynamic";
import { useContext, useEffect } from "react";
import { useSoundSystem } from "@/client/audio/useSoundSystem";
import { followHistory } from "@/client/address";
import { useGraphics } from "@/client/graphics";
import { watchErrors } from "@/client/report";
import { useTheme } from "@/client/theme";
import { PageLang, useLang, useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { BUNDLED } from "@/client/bundle";
import { AircraftTags } from "./scene/AircraftTags";
import { BottomDock } from "./ui/BottomDock";
import { Callouts } from "./ui/Callouts";
import { CameraBar } from "./ui/CameraBar";
import { Guide } from "./ui/Guide";
import { ModeMenu } from "./ui/ModeMenu";
import { PauseMenu } from "./ui/PauseMenu";
import { Radar } from "./ui/Radar";
import { ResultOverlay } from "./ui/ResultOverlay";
import { SessionTools } from "./ui/SessionHud";
import { DetailDock, StripBay } from "./ui/StripBay";
import { TopBar } from "./ui/TopBar";

const Scene = dynamic(() => import("./scene/Scene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  const t = useT();
  return <div className="scene-loading">{t("ui.loading.airport")}</div>;
}

export function GameShell() {
  const connect = useGame((s) => s.connect);
  const ready = useGame((s) => s.snapshot !== null);
  const screen = useGame((s) => s.screen);
  const epoch = useGame((s) => s.epoch);
  const t = useT();
  const pageLang = useContext(PageLang);
  useSoundSystem();

  useEffect(() => connect(), [connect]);
  useEffect(() => watchErrors(), []);
  // The browser's Back button leaves a game for the first screen: asked first, left on the second press.
  useEffect(
    () =>
      followHistory(
        () => useGame.getState().screen === "game",
        () => useGame.getState().askLeave(),
        () => useGame.getState().returnToMenu(),
      ),
    [],
  );
  useEffect(() => useGraphics.getState().load(), []);
  useEffect(() => useTheme.getState().load(), []);
  // A bundle is one page, in English: it opens in the player's language instead.
  useEffect(() => useLang.getState().load(BUNDLED ? undefined : pageLang), [pageLang]);

  useEffect(() => {
    // The control the keyboard moved to, if that is how focus got where it is. Asked as focus arrives:
    // any key pressed afterwards makes a control the mouse focused look keyboard-focused too.
    let keyed: Element | null = null;
    const onFocus = (e: FocusEvent) => {
      const el = e.target as Element | null;
      keyed = el?.matches("button, a[href], summary, [role=button]") && el.matches(":focus-visible") ? el : null;
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const game = useGame.getState();
      // The guide sits over everything, the menu screen included.
      if (game.guideOpen) {
        if (e.key === "Escape") game.closeGuide();
        return;
      }
      if (game.screen !== "game") return;
      if (e.code === "Space") {
        // Space presses the control the keyboard is on; a control last reached with the mouse is not in the way.
        if (keyed && keyed === document.activeElement) return;
        e.preventDefault();
        game.togglePause();
      } else if ((e.key === "l" || e.key === "L") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!game.menuOpen) game.toggleLog();
      } else if (e.key === "Escape") {
        if (game.menuOpen) game.closeMenu();
        else if (game.logOpen) game.closeLog();
        else if (game.selectedId) game.select(null);
        else game.openMenu();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focusin", onFocus);
    };
  }, []);

  if (screen === "menu") {
    return (
      <main className="game attract">
        <div className="scene">
          <Scene />
        </div>
        <ModeMenu />
        <Guide />
        {!ready && <div className="scene-loading">{t("ui.loading.connect")}</div>}
      </main>
    );
  }

  return (
    <main className="game">
      <div className="scene">
        <Scene />
        <AircraftTags />
      </div>
      <TopBar />
      {/* Left: the strip rack, and under it the tools the session gives (coach, sandbox). */}
      <div className="side">
        <StripBay />
        <SessionTools />
      </div>
      <CameraBar />
      <Callouts key={epoch} />
      {/* Bottom: the session's standing and the radio, under the rack and across to the radar. */}
      <BottomDock />
      {/* Right: the selected aircraft's panel over the radar, down to the dock's foot. */}
      <div className="rail">
        <DetailDock />
        <Radar />
      </div>
      <PauseMenu />
      <ResultOverlay />
      <Guide />
      {!ready && <div className="scene-loading">{t("ui.loading.connect")}</div>}
    </main>
  );
}
