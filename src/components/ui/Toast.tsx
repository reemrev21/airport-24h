"use client";
import { useEffect, useState } from "react";
import { useT } from "@/client/lang";
import { useGame } from "@/client/store";

export function Toast() {
  const toast = useGame((s) => s.toast);
  const t = useT();
  // The id of the toast whose time is up; a newer toast shows at once.
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setExpired(toast.id), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast || expired === toast.id) return null;
  return (
    <div className="toast" role="alert">
      {t.w(toast.message)}
    </div>
  );
}
