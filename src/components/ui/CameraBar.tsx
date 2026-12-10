"use client";
import { type CameraMode, useGame } from "@/client/store";

const MODES: Array<{ id: CameraMode; label: string; needsSelection: boolean }> = [
  { id: "airport", label: "공항 전경", needsSelection: false },
  { id: "tower", label: "관제탑", needsSelection: false },
  { id: "follow", label: "항공기 추적", needsSelection: true },
];

export function CameraBar() {
  const camera = useGame((s) => s.camera);
  const setCamera = useGame((s) => s.setCamera);
  const hasSelection = useGame((s) => s.selectedId !== null);
  return (
    <nav className="camerabar" aria-label="카메라">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className={camera === m.id ? "on" : ""}
          disabled={m.needsSelection && !hasSelection}
          title={m.needsSelection && !hasSelection ? "먼저 항공기를 선택하세요" : undefined}
          onClick={() => setCamera(m.id)}
        >
          {m.label}
        </button>
      ))}
    </nav>
  );
}
