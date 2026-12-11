"use client";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useSoundSystem } from "@/client/audio/useSoundSystem";
import { useGraphics } from "@/client/graphics";
import { useGame } from "@/client/store";
import { AircraftTags } from "./scene/AircraftTags";
import { AircraftPanel } from "./ui/AircraftPanel";
import { CameraBar } from "./ui/CameraBar";
import { CommsLog } from "./ui/CommsLog";
import { Radar } from "./ui/Radar";
import { StripBay } from "./ui/StripBay";
import { Toast } from "./ui/Toast";
import { TopBar } from "./ui/TopBar";

const Scene = dynamic(() => import("./scene/Scene"), {
  ssr: false,
  loading: () => <div className="scene-loading">공항을 불러오는 중…</div>,
});

export function GameShell() {
  const connect = useGame((s) => s.connect);
  const ready = useGame((s) => s.snapshot !== null);
  useSoundSystem();

  useEffect(() => connect(Math.floor(Math.random() * 1e9)), [connect]);
  useEffect(() => useGraphics.getState().load(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        useGame.getState().togglePause();
      } else if (e.key === "Escape") {
        useGame.getState().select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="game">
      <div className="scene">
        <Scene />
        <AircraftTags />
      </div>
      <TopBar />
      <StripBay />
      <AircraftPanel />
      <div className="bottom">
        <CommsLog />
        <Radar />
      </div>
      <CameraBar />
      <Toast />
      {!ready && <div className="scene-loading">관제 시스템을 연결하는 중…</div>}
    </main>
  );
}
