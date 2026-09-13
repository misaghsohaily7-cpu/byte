import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * H3 — unit tests for the pure core modules (dough/coffee/bread math,
 * units registry, nutrition calculator, JSON registry, rate limiter).
 * Node environment — no DOM, no DB, no network; tests import the modules
 * directly. Test files live next to their subjects as *.test.ts; component
 * CONTRACT tests (*.test.tsx) render with react-dom/server renderToString
 * — no jsdom dep (R2b).
 * The "@" alias mirrors tsconfig so "@/lib/..." imports resolve.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  // R2b: .tsx component tests render via react-dom/server (node env) —
  // the tsconfig keeps "jsx": "preserve" for Next, so pin the transform here.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
