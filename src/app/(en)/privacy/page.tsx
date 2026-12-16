import type { Metadata } from "next";
import { PrivacyPage, privacyMetadata } from "../../privacy";

export function generateMetadata(): Promise<Metadata> {
  return privacyMetadata("en");
}

export default function Page() {
  return <PrivacyPage lang="en" />;
}
