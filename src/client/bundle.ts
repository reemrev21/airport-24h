/**
 * The game can also be built as a folder to upload to a game portal (npm run itch), where it
 * runs from a page in some folder of the portal's, inside a frame on the portal's page:
 *
 *   - its files sit beside that page, in a folder only known once uploaded, so they are asked
 *     for relative to it (publicFile), and the address never moves off it (see address.ts:
 *     an address that is not one of the game's own leaves history alone);
 *   - there is one page, so it opens in the player's own language;
 *   - links to the site's other pages, and the address shared from a result, go to the site.
 */
export const BUNDLED = process.env.NEXT_PUBLIC_BUNDLE === "1";

/** The site the game is published at. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://airport-24h.vercel.app";

/** A file in public/, named from the site's root: as it is there, or beside the page in a bundle. */
export function publicFile(path: `/${string}`): string {
  return BUNDLED ? path.slice(1) : path;
}

/** One of the site's pages: at this origin, or on the site itself from a bundle. */
export function sitePage(path: string): string {
  return BUNDLED ? new URL(path, SITE_URL).href : path;
}
