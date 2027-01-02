import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EightSquare Labs",
    short_name: "EightSquare",
    description: "Chess game review and training powered by your Lichess archive.",
    start_url: "/dashboard/home",
    scope: "/",
    display: "standalone",
    background_color: "#f7f6f2",
    theme_color: "#1a4835",
    icons: [
      { src: "/icons/eightsquare-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/eightsquare-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
