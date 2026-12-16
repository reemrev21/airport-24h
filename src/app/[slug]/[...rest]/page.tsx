import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { gamePaths, placeOfPath } from "@/i18n/paths";
import { LANGS } from "@/i18n/text";
import { GamePage, siteMetadata } from "../../site";

type Props = { params: Promise<{ slug: string; rest: string[] }> };

/**
 * Every address of the game more than one word long: a mode in a language other than
 * English (/ko/endless), a scenario (/scenario/storm, /ko/scenario/storm). A game in
 * progress (…/play) is not among them: next.config.ts sends it back to these.
 */
export function generateStaticParams() {
  return LANGS.flatMap((lang) => gamePaths(lang))
    .map((path) => path.split("/").filter(Boolean))
    .filter((parts) => parts.length > 1)
    .map(([slug, ...rest]) => ({ slug, rest }));
}
export const dynamicParams = false;

async function place({ params }: Props) {
  const { slug, rest } = await params;
  const at = placeOfPath(`/${[slug, ...rest].join("/")}`);
  return at && !at.play ? at : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const at = await place(props);
  return at ? siteMetadata(at) : {};
}

export default async function Page(props: Props) {
  const at = await place(props);
  if (!at) notFound();
  return <GamePage {...at} />;
}
