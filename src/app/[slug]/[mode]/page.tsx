import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LANG_SLUGS, MODE_SLUGS, placeOfPath } from "@/i18n/paths";
import { GamePage, siteMetadata } from "../../site";

type Props = { params: Promise<{ slug: string; mode: string }> };

/** A mode in a language other than English (/ko/endless); nothing goes under a mode's own address. */
export function generateStaticParams() {
  return Object.keys(LANG_SLUGS).flatMap((slug) => MODE_SLUGS.map((mode) => ({ slug, mode })));
}
export const dynamicParams = false;

async function place({ params }: Props) {
  const { slug, mode } = await params;
  return placeOfPath(`/${slug}/${mode}`);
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
