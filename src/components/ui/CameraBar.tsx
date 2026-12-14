"use client";
import { PHASE_LABEL } from "@/client/format";
import { type CameraMode, useGame } from "@/client/store";

const MODES: Array<{ id: CameraMode; label: string; needsSelection: boolean }> = [
  { id: "auto", label: "자동 연출", needsSelection: false },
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
          title={
            m.needsSelection && !hasSelection
              ? "먼저 항공기를 선택하세요"
              : m.id === "auto"
                ? "착륙·이륙 같은 장면을 골라 카메라가 알아서 바뀝니다"
                : undefined
          }
          onClick={() => setCamera(m.id)}
        >
          {m.label}
        </button>
      ))}
      {camera === "auto" && <ShotCaption />}
    </nav>
  );
}

/** What the director is showing; click to open that aircraft's panel. */
function ShotCaption() {
  const subject = useGame((s) => s.directed?.subject ?? null);
  const aircraft = useGame((s) => (subject ? s.snapshot?.aircraft.find((a) => a.id === subject) : undefined));
  const select = useGame((s) => s.select);
  if (!aircraft) return null;
  return (
    <button type="button" className="shot-caption" onClick={() => select(aircraft.id)} title="이 항공기 정보 보기">
      <b>{aircraft.callsign}</b> {PHASE_LABEL[aircraft.phase]}
    </button>
  );
}
