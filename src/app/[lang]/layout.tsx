import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LANG_SLUGS } from "@/i18n/paths";
import { Document, siteMetadata } from "../site";

export { viewport } from "../site";

type Props = { params: Promise<{ lang: string }> };

/** The languages other than English; any other word here is a wrong address. */
export function generateStaticParams() {
  return Object.keys(LANG_SLUGS).map((lang) => ({ lang }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = LANG_SLUGS[(await params).lang];
  return lang ? siteMetadata(lang) : {};
}

export default async function Layout({ params, children }: Props & { children: React.ReactNode }) {
  const lang = LANG_SLUGS[(await params).lang];
  if (!lang) notFound();
  return <Document lang={lang}>{children}</Document>;
}
