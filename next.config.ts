import type { NextConfig } from "next";
import { getSecurityHeaders } from "./src/lib/security-headers";

const configuredBuildCpus = process.env.BYTE_BUILD_CPUS;
const buildCpus = configuredBuildCpus ? Number(configuredBuildCpus) : 2;
const configuredWebpackBuildWorker = process.env.BYTE_WEBPACK_BUILD_WORKER;
if (!Number.isInteger(buildCpus) || buildCpus < 1) {
  throw new Error("BYTE_BUILD_CPUS must be a positive integer when provided.");
}

type ImageRemotePattern = {
  protocol: "http" | "https";
  hostname: string;
  port?: string;
};

function buildImageRemotePatterns(): ImageRemotePattern[] {
  const patterns: ImageRemotePattern[] = [
    { protocol: "https", hostname: "**.arvanstorage.ir" },
    { protocol: "https", hostname: "**.arvanstorage.com" },
    { protocol: "https", hostname: "**.r2.dev" },
  ];
  const seen = new Set(patterns.map((p) => `${p.protocol}://${p.hostname}:${p.port ?? ""}`));

  for (const raw of [
    process.env.S3_PUBLIC_URL,
    process.env.S3_PUBLIC_BASE_URL,
    process.env.S3_ENDPOINT,
  ]) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      const protocol: "http" | "https" = parsed.protocol === "http:" ? "http" : "https";
      if (!parsed.hostname) continue;
      const port = parsed.port || undefined;
      const key = `${protocol}://${parsed.hostname}:${port ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      patterns.push(port ? { protocol, hostname: parsed.hostname, port } : { protocol, hostname: parsed.hostname });
    } catch {
      // Ignore malformed optional S3 URLs at config load; runtime validation handles them.
    }
  }

  return patterns;
}

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  // Ensure generateMetadata runs before headers flush so notFound() emits true HTTP 404 for browsers too.
  htmlLimitedBots: /.*/,
  // Bound prerender workers: each worker owns a database pool.
  experimental: {
    cpus: buildCpus,
    webpackBuildWorker: configuredWebpackBuildWorker === "0"
      ? false
      : configuredWebpackBuildWorker === "1"
        ? true
        : undefined,
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-aspect-ratio",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-collapsible",
      "@radix-ui/react-context-menu",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-hover-card",
      "@radix-ui/react-label",
      "@radix-ui/react-menubar",
      "@radix-ui/react-navigation-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-progress",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slider",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-toast",
      "@radix-ui/react-toggle",
      "@radix-ui/react-toggle-group",
      "@radix-ui/react-tooltip",
    ],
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
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 720, 800],
    remotePatterns: buildImageRemotePatterns(),
  },
};

const nextConfigWithHeaders: NextConfig = {
  ...nextConfig,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: getSecurityHeaders(),
      },
      {
        source: "/fonts/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/brand/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/img/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
};

export default nextConfigWithHeaders;
