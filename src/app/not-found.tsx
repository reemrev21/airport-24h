"use client";
import { useT } from "@/client/lang";
import { Notice } from "@/components/Notice";

export default function NotFound() {
  const t = useT();
  return (
    <Notice title={t("ui.notFound.title")} body={t("ui.notFound.body")}>
      {/* A full load, not a client transition: the game starts from a clean page. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="sign sign-go" href="/">
        {t("ui.notFound.home")}
      </a>
    </Notice>
  );
}
