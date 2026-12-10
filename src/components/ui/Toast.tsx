"use client";
import { useEffect, useState } from "react";
import { useGame } from "@/client/store";

export function Toast() {
  const toast = useGame((s) => s.toast);
  const [visible, setVisible] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) return;
    setVisible(toast.id);
    const t = setTimeout(() => setVisible(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast || visible !== toast.id) return null;
  return (
    <div className="toast" role="alert">
      {toast.message}
    </div>
  );
}
