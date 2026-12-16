/*
 * Keeps the game playable without a connection once it has been opened online.
 *
 *   pages                       the network first, the saved copy when it does not answer
 *   /_next/static/              named by their contents, so a saved one never goes stale
 *   /models/ /textures/ /icons/ the saved copy at once, refreshed behind it
 *
 * Nothing here is about the player: only the site's own files are saved.
 */
const VERSION = "v1";
const PAGES = `a24h-pages-${VERSION}`;
const BUILD = `a24h-build-${VERSION}`;
const ASSETS = `a24h-assets-${VERSION}`;
const KEEP = new Set([PAGES, BUILD, ASSETS]);

/** Build files from old deployments pile up; past this many the oldest go. */
const BUILD_LIMIT = 400;
/** How long a page waits on a slow network before the saved copy is shown. */
const PAGE_PATIENCE = 4000;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("a24h-") && !KEEP.has(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

function bucket(url) {
  if (url.pathname.startsWith("/_next/static/")) return BUILD;
  if (/^\/(models|textures|icons)\//.test(url.pathname)) return ASSETS;
  return PAGES;
}

/** Ours to save: a plain same-origin GET, and not the visit counter. */
function ours(request, url) {
  return (
    request.method === "GET" &&
    url.origin === self.location.origin &&
    !request.headers.has("range") &&
    !url.pathname.startsWith("/_vercel/") &&
    url.pathname !== "/sw.js"
  );
}

async function save(name, request, response) {
  if (!response || response.status !== 200 || response.type !== "basic") return;
  const cache = await caches.open(name);
  await cache.put(request, response);
  if (name !== BUILD) return;
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - BUILD_LIMIT))) await cache.delete(old);
}

async function fromNetwork(name, request) {
  const response = await fetch(request);
  // Saved behind the answer; a full disk must not fail the request.
  save(name, request, response.clone()).catch(() => {});
  return response;
}

async function savedFirst(name, request) {
  return (await caches.match(request)) ?? fromNetwork(name, request);
}

async function savedThenRefreshed(event, name, request) {
  const saved = await caches.match(request);
  const fresh = fromNetwork(name, request);
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return saved;
}

async function networkFirst(request, patience) {
  // The same address answers differently to a page load and to the router; the saved copies are told apart by it.
  const saved = () => caches.match(request, { ignoreVary: true });
  const fresh = fromNetwork(PAGES, request);
  try {
    if (!patience) return await fresh;
    const late = new Promise((resolve) => setTimeout(resolve, patience, null));
    const first = await Promise.race([fresh, late]);
    if (first) return first;
    return (await saved()) ?? (await fresh);
  } catch (error) {
    const copy = await saved();
    if (copy) return copy;
    throw error;
  }
}

/** A game in progress has no page of its own: asked for afresh, its address leads back to where it was started. */
const PLAYING = /^(\/.+)\/play\/?$/;

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (!ours(request, url)) return;
  const playing = request.mode === "navigate" && PLAYING.exec(url.pathname);
  if (playing) {
    // Only the path changes. Read afresh as an address, one that starts with two slashes
    // (//elsewhere.example/play) would name another site.
    const back = new URL(url.href);
    back.pathname = playing[1];
    event.respondWith(Response.redirect(back.href, 307));
    return;
  }
  const name = bucket(url);
  if (name === BUILD) event.respondWith(savedFirst(name, request));
  else if (name === ASSETS) event.respondWith(savedThenRefreshed(event, name, request));
  else event.respondWith(networkFirst(request, request.mode === "navigate" ? PAGE_PATIENCE : 0));
});

/** The page's own files were fetched before this worker was in charge; it sends their addresses to be saved too. */
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "warm" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      for (const address of data.urls) {
        try {
          const url = new URL(address, self.location.origin);
          const request = new Request(url.href);
          if (!ours(request, url) || (await caches.match(request))) continue;
          await save(bucket(url), request, await fetch(request));
        } catch {
          // One file that will not save is no reason to stop.
        }
      }
    })(),
  );
});
