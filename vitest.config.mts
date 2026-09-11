import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * H3 — unit tests for the pure core modules (dough/coffee/bread math,
 * units registry, nutrition calculator, JSON registry, rate limiter).
 * Node environment — no DOM, no DB, no network; tests import the modules
 * directly. Test files live next to their subjects as *.test.ts.
 * The "@" alias mirrors tsconfig so "@/lib/..." imports resolve.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
