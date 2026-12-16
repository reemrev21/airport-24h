"use client";
import { Analytics } from "@vercel/analytics/next";
import { useSyncExternalStore } from "react";
import { optedOut } from "@/client/report";

const never = () => () => {};

/** Visit counts, without cookies; not loaded at all for a browser that asks not to be counted. */
export function Stats() {
  const counted = useSyncExternalStore(never, () => !optedOut(), () => false);
  return counted ? <Analytics /> : null;
}
