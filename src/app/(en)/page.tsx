import type { Metadata } from "next";
import { GamePage, siteMetadata } from "../site";

const HOME = { lang: "en", mode: null } as const;

export function generateMetadata(): Promise<Metadata> {
  return siteMetadata(HOME);
}

export default function Page() {
  return <GamePage {...HOME} />;
}
