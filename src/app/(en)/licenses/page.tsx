import type { Metadata } from "next";
import { LicensesPage, licensesMetadata } from "../../licenses";

export function generateMetadata(): Promise<Metadata> {
  return licensesMetadata("en");
}

export default function Page() {
  return <LicensesPage lang="en" />;
}
