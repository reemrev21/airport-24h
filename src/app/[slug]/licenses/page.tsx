import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LANG_SLUGS } from "@/i18n/paths";
import { LicensesPage, licensesMetadata } from "../../licenses";

type Props = { params: Promise<{ slug: string }> };

/** The page of licences in a language other than English (/ko/licenses); a mode's address has none. */
export function generateStaticParams() {
  return Object.keys(LANG_SLUGS).map((slug) => ({ slug }));
}
export const dynamicParams = false;

async function langOf({ params }: Props) {
  const { slug } = await params;
  return Object.hasOwn(LANG_SLUGS, slug) ? (LANG_SLUGS[slug] ?? null) : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = await langOf(props);
  return lang ? licensesMetadata(lang) : {};
}

export default async function Page(props: Props) {
  const lang = await langOf(props);
  if (!lang) notFound();
  return <LicensesPage lang={lang} />;
}
