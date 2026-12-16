import { notFound } from "next/navigation";
import { LANG_SLUGS } from "@/i18n/paths";
import { GamePage } from "../site";

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const lang = LANG_SLUGS[(await params).lang];
  if (!lang) notFound();
  return <GamePage lang={lang} />;
}
