import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AIRPORT 24H",
    short_name: "AIRPORT 24H",
    description: "Real-time airport control simulator. Run an airport's day, from landing to takeoff.",
    start_url: "/",
    display: "standalone",
    background_color: "#14202c",
    theme_color: "#14202c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
