"use client";
import { useEffect } from "react";
import { useT } from "@/client/lang";
import { Notice } from "@/components/Notice";

export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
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
