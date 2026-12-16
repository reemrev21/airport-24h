import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No need to tell every visitor what the site is built with.
  poweredByHeader: false,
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
        // devices listed. Sharing and the clipboard, which it does use, are left alone.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        // The service worker is asked for afresh each time, so a new deployment replaces it at once.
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
