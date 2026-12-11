import type { NextConfig } from "next";

const configuredBuildCpus = process.env.BYTE_BUILD_CPUS;
const buildCpus = configuredBuildCpus ? Number(configuredBuildCpus) : 2;
const configuredWebpackBuildWorker = process.env.BYTE_WEBPACK_BUILD_WORKER;
if (!Number.isInteger(buildCpus) || buildCpus < 1) {
  throw new Error("BYTE_BUILD_CPUS must be a positive integer when provided.");
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1"],
  // Bound prerender workers: each worker owns a database pool.
  experimental: {
    agentUpgrade: "security",
    cpus: buildCpus,
    webpackBuildWorker: configuredWebpackBuildWorker === "0"
      ? false
      : configuredWebpackBuildWorker === "1"
        ? true
        : undefined,
  },
  // Keep production output separate from development output and route types.
  distDir: process.env.NODE_ENV === "production"
    ? process.env.BYTE_NEXT_DIST_DIR ?? ".next-release"
    : process.env.BYTE_DEV_NEXT_DIST_DIR ?? ".next",
  /* H1 — hygiene flip: type errors fail the build; StrictMode ON in dev. */
  typescript: {
    ignoreBuildErrors: false,
    tsconfigPath: process.env.NODE_ENV === "production" ? "tsconfig.release.json" : "tsconfig.json",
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


