"use client";
import { useState } from "react";
import { useT } from "@/client/lang";
import { CommsLog } from "./CommsLog";
import { SessionStats } from "./SessionHud";

/**
 * The console's foot: one panel under the strip rack and across the view to the radar.
 * The session's standing on the left, as wide as the rack above it; the radio in the rest,
 * ruled off by a hairline. Its height is the same in every mode, so it never moves.
 */
export function BottomDock() {
  const [folded, setFolded] = useState(false);
  const t = useT();
  return (
    <div className={`bottom-dock${folded ? " folded" : ""}`} role="group" aria-label={t("ui.dock.label")}>
      <SessionStats />
      <CommsLog folded={folded} onFold={() => setFolded((v) => !v)} />
    </div>
  );
}
