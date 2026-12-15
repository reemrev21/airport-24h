"use client";
import { type ReactNode, useEffect } from "react";
import { useLang } from "@/client/lang";
import { useTheme } from "@/client/theme";

/** A full-screen card for when there is no game to show: an error, or a wrong address. */
export function Notice({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  // These screens can be the first thing on the page, so they pick up the player's settings themselves.
  useEffect(() => useTheme.getState().load(), []);
  useEffect(() => useLang.getState().load(), []);
  return (
    <main className="notice">
      <div className="overlay-card">
        <h1 className="overlay-title">{title}</h1>
        <p className="overlay-sub">{body}</p>
        <div className="overlay-actions">{children}</div>
      </div>
    </main>
  );
}
