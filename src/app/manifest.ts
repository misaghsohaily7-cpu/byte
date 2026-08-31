import type { MetadataRoute } from "next";

/**
 * PWA-lite site manifest — served at /manifest.webmanifest by the file
 * convention. Metadata-only for now (no service worker: the app is a
 * hash-routed SPA shell; offline caching lands only if a SW is added later).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BYTE — Digital Food Culture",
    short_name: "BYTE",
    description:
      "A bilingual (Persian/English) food platform with a retro digital soul. بایت؛ دیجیتال فود کالچر.",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F0E1",
    theme_color: "#F6F0E1",
    lang: "fa",
    dir: "rtl",
    categories: ["food", "lifestyle", "education"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
