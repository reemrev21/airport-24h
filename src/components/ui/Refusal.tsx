"use client";
import { useEffect, useState } from "react";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";

/** How long a refusal stays up, real ms. */
const SHOW_MS = 4000;

/**
 * Why the last instruction was refused, shown where it was given: under an
 * aircraft's commands, or in the sandbox card for a notice (`aircraftId` null).
 */
export function Refusal({ aircraftId }: { aircraftId: string | null }) {
  const toast = useGame((s) => s.toast);
  const t = useT();
  // The id of the refusal whose time is up; a newer one shows at once.
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setExpired(toast.id), SHOW_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast || toast.aircraftId !== aircraftId || expired === toast.id) return null;
  return (
    <p key={toast.id} className="refusal" role="alert">
      {t.w(toast.message)}
    </p>
  );
}
