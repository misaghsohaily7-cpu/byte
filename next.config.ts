import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* H1 — hygiene flip: type errors fail the build; StrictMode ON in dev. */
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: true,
};

export default nextConfig;
