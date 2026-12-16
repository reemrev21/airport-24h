import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { placeOfPath } from "@/i18n/paths";
import { GamePage, siteMetadata } from "../site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = placeOfPath(`/${(await params).slug}`);
  return place ? siteMetadata(place) : {};
}

export default async function Page({ params }: Props) {
  const place = placeOfPath(`/${(await params).slug}`);
  if (!place) notFound();
  return <GamePage {...place} />;
}
