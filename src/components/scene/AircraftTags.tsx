"use client";
import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { MS_TO_KT, M_TO_FT } from "@/client/format";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";
import { labelElements } from "./labels";

const Tag = memo(function Tag({ id }: { id: string }) {
  const select = useGame((s) => s.select);
  const selected = useGame((s) => s.selectedId === id);
  const info = useGame(
    useShallow((s) => {
      const a = s.snapshot?.aircraft.find((x) => x.id === id);
      return a
        ? {
            callsign: a.callsign,
            onGround: a.onGround,
            alt: Math.round((a.alt * M_TO_FT) / 100),
            kt: Math.round(a.speed * MS_TO_KT),
            crashed: a.phase === "CRASHED",
            emergency: a.emergency !== null,
            attention: a.available.some((c) => c !== "ASSIGN_GATE" && c !== "HOLD_POSITION"),
          }
        : null;
    }),
  );
  if (!info) return null;
  return (
    <button
      type="button"
      ref={(el) => {
        if (!el) return;
        el.style.visibility = "hidden";
        labelElements.set(id, el);
        return () => {
          labelElements.delete(id);
        };
      }}
      className={`tag${selected ? " tag-selected" : ""}${info.attention ? " tag-attention" : ""}${info.crashed ? " tag-crashed" : ""}${info.emergency ? " tag-emergency" : ""}`}
      tabIndex={-1}
      onClick={() => select(id)}
    >
      <span className="tag-cs">{info.callsign}</span>
      {!info.onGround && (
        <span className="tag-data">
          {String(info.alt).padStart(3, "0")} {info.kt}
        </span>
      )}
    </button>
  );
});

/** Data tags over the 3D view, one per aircraft. */
export function AircraftTags() {
  const ids = useGame(useShallow((s) => (s.snapshot?.aircraft ?? []).map((a) => a.id)));
  const t = useT();
  return (
    // Pointer shortcuts only: the strip bay is the keyboard and screen-reader way in.
    <div className="tags" aria-hidden="true" aria-label={t("ui.tags.label")}>
      {ids.map((id) => (
        <Tag key={id} id={id} />
      ))}
    </div>
  );
}
