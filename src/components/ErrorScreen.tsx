"use client";
import { useEffect } from "react";
import { useT } from "@/client/lang";
import { reportError } from "@/client/report";
import { Notice } from "@/components/Notice";

export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
    reportError(error, "screen");
  }, [error]);
  return (
    <Notice title={t("ui.error.title")} body={t("ui.error.body")}>
      <button type="button" className="sign sign-go" onClick={() => retry()}>
        {t("ui.error.retry")}
      </button>
      <button type="button" className="sign sign-location" onClick={() => window.location.reload()}>
        {t("ui.error.reload")}
      </button>
    </Notice>
  );
}
