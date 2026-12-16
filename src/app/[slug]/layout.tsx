import { notFound } from "next/navigation";
import { LANG_SLUGS, MODE_SLUGS, placeOfPath } from "@/i18n/paths";
import { Document } from "../site";

export { viewport } from "../site";

/** One word after the site's address: a language (/ko), or a mode in English (/endless). Any other is a wrong address. */
export function generateStaticParams() {
  return [...Object.keys(LANG_SLUGS), ...MODE_SLUGS].map((slug) => ({ slug }));
}
export const dynamicParams = false;

export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}) {
  const place = placeOfPath(`/${(await params).slug}`);
  if (!place) notFound();
  return <Document lang={place.lang}>{children}</Document>;
}
