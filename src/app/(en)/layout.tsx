import type { Metadata } from "next";
import { Document, siteMetadata } from "../site";

export { viewport } from "../site";

export function generateMetadata(): Promise<Metadata> {
  return siteMetadata("en");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Document lang="en">{children}</Document>;
}
