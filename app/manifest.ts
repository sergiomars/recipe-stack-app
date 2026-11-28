import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daheim – Haushalt im Blick",
    short_name: "Daheim",
    description: "Rezepte, Einkauf und geplante Menüs für zuhause.",
    start_url: "/",
    display: "standalone",
    background_color: "#f0faf8",
    theme_color: "#08766e",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
