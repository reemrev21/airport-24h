import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Each language's address has its own <html lang>, so there is no single layout to draw a
  // wrong address in: app/global-not-found.tsx is the whole page for those.
  experimental: { globalNotFound: true },
};

export default nextConfig;
