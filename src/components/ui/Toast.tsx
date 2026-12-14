"use client";
import { useEffect, useState } from "react";
import { useGame } from "@/client/store";

export function Toast() {
  const toast = useGame((s) => s.toast);
  // The id of the toast whose time is up; a newer toast shows at once.
  const [expired, setExpired] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setExpired(toast.id), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast || expired === toast.id) return null;
  return (
    <div className="toast" role="alert">
      {toast.message}
    </div>
  );
}
