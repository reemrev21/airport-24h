import type { Metadata } from "next";
import { NotFoundNotice } from "@/components/NotFoundNotice";
import { Document } from "./site";

export { viewport } from "./site";

export const metadata: Metadata = { title: "AIRPORT 24H", robots: { index: false } };

/** Any address that isn't the game's. A page of its own: no layout is drawn around it. */
export default function GlobalNotFound() {
  return (
    <Document lang="en">
      <NotFoundNotice />
    </Document>
  );
}
