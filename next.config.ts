import type { NextConfig } from "next";

const DEV = process.env.NODE_ENV === "development";
/** A preview deployment carries Vercel's comment toolbar, which is served from vercel.live. */
const PREVIEW = process.env.VERCEL_ENV === "preview";
/**
 * Built to upload to a game portal (scripts/itch.mjs), whose folder for it is known only once
 * uploaded: the framework's files are named under a stand-in address, which the script turns
 * into one relative to the page.
 */
const BUNDLE_PREFIX = process.env.NEXT_PUBLIC_BUNDLE === "1" ? "https://bundle.invalid" : undefined;

/**
 * What a page may load and where it may be shown: the site's own files and nothing else.
 *
 * The pages are built once and served as files, so there is no request to mint a nonce for,
 * and the scripts Next.js writes into each page (the page's data) differ from page to page:
 * inline scripts are allowed as a whole. Everything else is held to this origin.
 *
 *   script-src    'wasm-unsafe-eval' for the models' decoder (meshopt), which is WebAssembly;
 *                 in development React rebuilds server stacks with eval
 *   style-src     'unsafe-inline' for style attributes in the served HTML
 *   img-src       a model's textures are read out of its file as blob: addresses
 *   connect-src   and fetched from those addresses
 *   frame-ancestors  no other site shows the game inside a frame of its own
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${DEV ? " 'unsafe-eval'" : ""}${PREVIEW ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${PREVIEW ? " https://vercel.live" : ""}`,
  `img-src 'self' blob: data:${PREVIEW ? " https://vercel.live https://vercel.com" : ""}`,
  `font-src 'self'${PREVIEW ? " https://vercel.live https://assets.vercel.com" : ""}`,
  `connect-src 'self' blob: data:${PREVIEW ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
  "worker-src 'self' blob:",
  `frame-src ${PREVIEW ? "https://vercel.live" : "'none'"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No need to tell every visitor what the site is built with.
  poweredByHeader: false,
  assetPrefix: BUNDLE_PREFIX,
  // Each language's address has its own <html lang>, so there is no single layout to draw a
  // wrong address in: app/global-not-found.tsx is the whole page for those.
  experimental: { globalNotFound: true },
  // A game in progress is at /play under its mode (/ko/endless/play). There is nothing to
  // resume from, so asking for that address afresh leads back to where the game was started.
  async redirects() {
    return [{ source: "/:path+/play", destination: "/:path+", permanent: false }];
  },
  async headers() {
    return [
      {
        // Every answer: files are what their type says they are, other sites learn no more than
        // this one's name from a link followed out of it, and the game asks for none of the
        // devices listed. Sharing and the clipboard, which it does use, are left alone. A page
        // loads only what the policy above names, and is framed by no site but this one
        // (X-Frame-Options says the same to a browser that does not read frame-ancestors).
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        // The service worker is asked for afresh each time, so a new deployment replaces it at once.
        // Its own, narrower policy replaces the pages': of two rules for one header the later wins.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
