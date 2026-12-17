"use client";
import { useT } from "@/client/lang";
import { type CameraMode, useGame } from "@/client/store";

/** Named on screen by `ui.camera.<id>`. */
const MODES: Array<{ id: CameraMode; needsSelection: boolean }> = [
  { id: "auto", needsSelection: false },
  { id: "airport", needsSelection: false },
  { id: "tower", needsSelection: false },
  { id: "follow", needsSelection: true },
];

export function CameraBar() {
  const camera = useGame((s) => s.camera);
  const setCamera = useGame((s) => s.setCamera);
  const hasSelection = useGame((s) => s.selectedId !== null);
  const t = useT();
  return (
    <nav className="camerabar" aria-label={t("ui.camera.label")}>
      <div className="seg-control" role="group" aria-label={t("ui.camera.label")}>
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={camera === m.id ? "on" : ""}
            aria-pressed={camera === m.id}
            disabled={m.needsSelection && !hasSelection}
            title={
              m.needsSelection && !hasSelection
                ? t("ui.camera.needsSelection")
                : m.id === "auto"
                  ? t("ui.camera.autoHint")
                  : undefined
            }
            onClick={() => setCamera(m.id)}
          >
            {t(`ui.camera.${m.id}`)}
          </button>
        ))}
      </div>
      {camera === "auto" && <ShotCaption />}
    </nav>
  );
}

/** What the director is showing; click to open that aircraft's strip. */
function ShotCaption() {
  const subject = useGame((s) => s.directed?.subject ?? null);
  const aircraft = useGame((s) => (subject ? s.snapshot?.aircraft.find((a) => a.id === subject) : undefined));
  const select = useGame((s) => s.select);
  const t = useT();
  if (!aircraft) return null;
  return (
    <button type="button" className="shot-caption" onClick={() => select(aircraft.id)} title={t("ui.camera.captionHint")}>
      <b>{aircraft.callsign}</b> {t(`ui.phase.${aircraft.phase}`)}
    </button>
  );
}
