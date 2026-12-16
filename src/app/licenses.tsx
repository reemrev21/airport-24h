import type { Metadata } from "next";
import { translate } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { gamePath, licensesPath, manifestPath } from "@/i18n/paths";
import { LANGS, type Lang } from "@/i18n/text";
import notices from "@/data/licenses.json";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** A page for whoever goes looking, not one to find the game by: kept out of search results. */
export async function licensesMetadata(lang: Lang): Promise<Metadata> {
  await loadLocale(lang);
  return {
    metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
    title: `${translate(lang, "ui.menu.licenses")} — AIRPORT 24H`,
    robots: { index: false },
    manifest: manifestPath(lang),
    alternates: {
      canonical: licensesPath(lang),
      languages: Object.fromEntries(LANGS.map((l) => [l, licensesPath(l)])),
    },
  };
}

function Notice({ name, version, license, url, text }: { name: string; version?: string; license: string; url?: string | null; text: string }) {
  return (
    <details className="credit">
      <summary>
        <span className="credit-name">{name}</span>
        {version && <span className="credit-version">{version}</span>}
        <span className="credit-license">{license}</span>
      </summary>
      {url && (
        <a className="credit-url" href={url} rel="noopener noreferrer" target="_blank">
          {url.replace(/^https?:\/\//, "")}
        </a>
      )}
      <pre>{text}</pre>
    </details>
  );
}

/** Whose work the game is built on, and the terms each came with. The terms themselves are in English, as issued. */
export async function LicensesPage({ lang }: { lang: Lang }) {
  await loadLocale(lang);
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  return (
    <main className="credits">
      <div className="credits-page">
        <a className="credits-back" href={gamePath(lang)}>
          <span aria-hidden>←</span> {t("ui.licenses.back")}
        </a>
        <h1>{t("ui.menu.licenses")}</h1>
        <p className="credits-lede">{t("ui.licenses.intro")}</p>
        <p className="credits-lede">{t("ui.licenses.own")}</p>

        <section aria-labelledby="credits-font">
          <h2 id="credits-font">{t("ui.licenses.font")}</h2>
          <div className="specimen" aria-hidden>
            <span className="specimen-name">B612</span>
            <span className="specimen-line">PGN1491 RWY 09 G4 06:33</span>
          </div>
          <p className="credits-note">{t("ui.licenses.fontNote")}</p>
          <Notice name={notices.font.name} license={notices.font.license} text={notices.font.text} />
        </section>

        <section aria-labelledby="credits-software">
          <h2 id="credits-software">
            {t("ui.licenses.software")} <span className="credits-count">{notices.packages.length}</span>
          </h2>
          {notices.packages.map((p) => (
            <Notice key={`${p.name} ${p.version}`} {...p} />
          ))}
        </section>
      </div>
    </main>
  );
}
