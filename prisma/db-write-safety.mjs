import nextEnv from "@next/env";
import { assertConfiguredNeonTarget, loadNeonConfig } from "./db-target-safety.mjs";
import { assertTestDatabaseReady } from "./test-db-safety.mjs";

export function assertDatabaseWriteTarget() {
  nextEnv.loadEnvConfig(process.cwd());
  const target = process.env.BYTE_DB_TARGET;
  if (target === "test") {
    const ready = assertTestDatabaseReady();
    process.env.DATABASE_URL = ready.databaseUrl.toString();
    process.env.DIRECT_URL = ready.directUrl;
    return target;
  }
  if (target !== "development") {
    throw new Error("Set BYTE_DB_TARGET=development or test explicitly before running a seed; staging and production seeds are disabled.");
  }
  const config = loadNeonConfig();
  const databaseUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL || databaseUrl;
  assertConfiguredNeonTarget("development", databaseUrl, directUrl, config);
  process.env.DATABASE_URL = databaseUrl;
  process.env.DIRECT_URL = directUrl;
  return target;
}
