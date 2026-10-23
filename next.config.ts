import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Bound prerender workers: each worker owns a database pool.
  experimental: { cpus: 2 },
  // Keep performance builds isolated from the running development server.
  distDir: process.env.BYTE_BUILD_DIR || ".next",
  /* H1 — hygiene flip: type errors fail the build; StrictMode ON in dev. */
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: true,
  /* SEO1a — the JSON-LD raster spec widths (src/lib/seo/jsonld.ts
   * RECIPE_IMAGE_SPECS): 720/800 are not default optimizer sizes; without
   * this the generator's URLs would 400. Defaults kept intact, additive. */
  images: {
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 720, 800],
  },
};

export default nextConfig;


