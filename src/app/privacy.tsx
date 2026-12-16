import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/client/contact";
import { translate } from "@/i18n/format";
import { loadLocale } from "@/i18n/locales";
import { gamePath, manifestPath, privacyPath } from "@/i18n/paths";
import { LANGS, type Lang } from "@/i18n/text";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

/** When what the page says last changed. Move it whenever the game starts keeping or sending something else. */
const UPDATED = new Date(Date.UTC(2026, 11, 16));

/** A page for whoever goes looking, not one to find the game by: kept out of search results. */
export async function privacyMetadata(lang: Lang): Promise<Metadata> {
  await loadLocale(lang);
  return {
    metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
    title: `${translate(lang, "ui.menu.privacy")} — AIRPORT 24H`,
    robots: { index: false },
    manifest: manifestPath(lang),
    alternates: {
      canonical: privacyPath(lang),
      languages: Object.fromEntries(LANGS.map((l) => [l, privacyPath(l)])),
    },
  };
}

/**
 * What the game keeps and what it sends, in plain words. It must stay true to the code:
 * the saves (client/storage), the reports (client/report), the share and the career code.
 */
export async function PrivacyPage({ lang }: { lang: Lang }) {
  await loadLocale(lang);
  const t = (k: Parameters<typeof translate>[1], p?: Parameters<typeof translate>[2]) => translate(lang, k, p);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(UPDATED);
  return (
    <main className="credits">
      <div className="credits-page">
        <a className="credits-back" href={gamePath(lang)}>
          <span aria-hidden>←</span> {t("ui.licenses.back")}
        </a>
        <h1>{t("ui.menu.privacy")}</h1>
        <p className="credits-lede">{t("ui.privacy.intro")}</p>
        <p className="credits-lede">{t("ui.privacy.updated", { date })}</p>

        <section aria-labelledby="privacy-device">
          <h2 id="privacy-device">{t("ui.privacy.device.title")}</h2>
          <p>{t("ui.privacy.device.about")}</p>
          <ul className="credits-list">
            <li>{t("ui.privacy.device.settings")}</li>
            <li>{t("ui.privacy.device.progress")}</li>
            <li>{t("ui.privacy.device.learned")}</li>
          </ul>
          <p className="credits-note">{t("ui.privacy.device.erase")}</p>
        </section>

        <section aria-labelledby="privacy-stats">
          <h2 id="privacy-stats">{t("ui.privacy.stats.title")}</h2>
          <p>{t("ui.privacy.stats.about")}</p>
          <ul className="credits-list">
            <li>{t("ui.privacy.stats.page")}</li>
            <li>{t("ui.privacy.stats.device")}</li>
            <li>{t("ui.privacy.stats.game")}</li>
            <li>{t("ui.privacy.stats.share")}</li>
            <li>{t("ui.privacy.stats.error")}</li>
          </ul>
          <p className="credits-note">{t("ui.privacy.stats.optOut")}</p>
        </section>

        <section aria-labelledby="privacy-host">
          <h2 id="privacy-host">{t("ui.privacy.host.title")}</h2>
          <p>{t("ui.privacy.host.about")}</p>
          <a className="credit-url" href="https://vercel.com/legal/privacy-policy" rel="noopener noreferrer" target="_blank">
            vercel.com/legal/privacy-policy
          </a>
        </section>

        <section aria-labelledby="privacy-share">
          <h2 id="privacy-share">{t("ui.privacy.share.title")}</h2>
          <p>{t("ui.privacy.share.about")}</p>
        </section>

        <section aria-labelledby="privacy-contact">
          <h2 id="privacy-contact">{t("ui.privacy.contact.title")}</h2>
          <p>{t("ui.privacy.contact.about")}</p>
          <a className="credit-url" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
        </section>
      </div>
    </main>
  );
}
