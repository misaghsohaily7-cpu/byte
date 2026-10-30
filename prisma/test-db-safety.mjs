import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { assertConfiguredNeonTarget, expectedNeonTestUrls, loadNeonConfig, parsePostgresUrl, sameDatabase } from "./db-target-safety.mjs";

function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, "$2")]] : [];
  }));
}

export function loadLocalTestDatabaseEnvironment(root = process.cwd()) {
  const file = path.join(root, ".env.test.local");
  if (!existsSync(file)) throw new Error(".env.test.local is missing; run pnpm db:test:prepare first.");
  return parseEnv(readFileSync(file, "utf8"));
}

export function parseTestDatabaseUrl(value, config = loadNeonConfig()) {
  const actual = parsePostgresUrl(value, "BYTE_TEST_DATABASE_URL");
  const expected = expectedNeonTestUrls(config).pooled;
  const parsedExpected = parsePostgresUrl(expected, "allowlisted Neon test URL");
  if (!sameDatabase(actual, parsedExpected) || actual.database !== "byte_test" ||
      actual.url.searchParams.get("sslmode") !== "require") {
    throw new Error("Test DB must be the dedicated byte_test database on the allowlisted Neon test project; refusing any other target.");
  }
  return actual.url;
}

export function assertTestDatabaseEnvironment(env = process.env, config = loadNeonConfig()) {
  const urls = expectedNeonTestUrls(config);
  const pooled = parseTestDatabaseUrl(env.BYTE_TEST_DATABASE_URL, config);
  const direct = parsePostgresUrl(env.BYTE_TEST_DIRECT_URL, "BYTE_TEST_DIRECT_URL");
  if (!sameDatabase(direct, parsePostgresUrl(urls.direct, "allowlisted direct Neon test URL")) ||
      direct.database !== "byte_test" || direct.url.searchParams.get("sslmode") !== "require") {
    throw new Error("BYTE_TEST_DIRECT_URL must identify byte_test on the allowlisted Neon test project.");
  }
  if (!sameDatabase(parsePostgresUrl(pooled), direct)) {
    throw new Error("Pooled and direct test URLs must identify the same isolated Neon test database.");
  }
  return pooled;
}

export function assertTestDatabaseReady(env = process.env, root = process.cwd()) {
  const config = loadNeonConfig(root, env);
  const local = loadLocalTestDatabaseEnvironment(root);
  const resolved = { ...local, ...env, ...config };
  // Keep the app-specific test connection generated during prepare, not values
  // from .env, .env.local, or a runtime process override.
  resolved.BYTE_TEST_DATABASE_URL = env.BYTE_TEST_DATABASE_URL ?? local.BYTE_TEST_DATABASE_URL;
  resolved.BYTE_TEST_DIRECT_URL = env.BYTE_TEST_DIRECT_URL ?? local.BYTE_TEST_DIRECT_URL;
  const databaseUrl = assertTestDatabaseEnvironment(resolved, config);
  if (!resolved.BYTE_TEST_ACCOUNT_PASSWORD || resolved.BYTE_TEST_ACCOUNT_PASSWORD.length < 24) {
    throw new Error("Isolated test account password is missing; refusing a database write.");
  }
  assertConfiguredNeonTarget("test", databaseUrl, resolved.BYTE_TEST_DIRECT_URL, config);
  return { env: resolved, databaseUrl, directUrl: resolved.BYTE_TEST_DIRECT_URL };
}
