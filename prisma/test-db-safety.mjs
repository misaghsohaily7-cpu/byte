import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function loadLocalTestDatabaseEnvironment(root = process.cwd()) {
  const file = path.join(root, ".env.test.local");
  if (!existsSync(file)) throw new Error(".env.test.local is missing; run pnpm db:test:prepare first.");
  return Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    return match ? [[match[1], match[2].replace(/^(['"])(.*)\1$/, "$2")]] : [];
  }));
}

export function parseTestDatabaseUrl(value) {
  if (!value) throw new Error("BYTE_TEST_DATABASE_URL is required; refusing to fall back to DATABASE_URL.");
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("BYTE_TEST_DATABASE_URL is not a valid PostgreSQL URL.");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "5433" ||
    database !== "byte_test" ||
    url.username !== "byte_test"
  ) {
    throw new Error("Test DB must be byte_test on 127.0.0.1:5433 with the byte_test role; refusing any other target.");
  }
  return url;
}

export function assertTestDatabaseEnvironment(env = process.env) {
  const url = parseTestDatabaseUrl(env.BYTE_TEST_DATABASE_URL);
  if (env.BYTE_TEST_DIRECT_URL) {
    const direct = parseTestDatabaseUrl(env.BYTE_TEST_DIRECT_URL);
    if (direct.href !== url.href) throw new Error("BYTE_TEST_DIRECT_URL must match BYTE_TEST_DATABASE_URL for the isolated test instance.");
  }
  return url;
}

export function assertTestDatabaseContainer(expectedPassword) {
  if (!expectedPassword || expectedPassword.length < 32) throw new Error("Test DB password is missing; refusing the database container.");
  const result = spawnSync("docker", ["inspect", "byte-test-postgres"], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) throw new Error("Could not verify byte-test-postgres; refusing a database write.");
  let container;
  try { container = JSON.parse(result.stdout)[0]; } catch { throw new Error("Could not parse the test DB container identity; refusing a database write."); }
  const binding = container?.NetworkSettings?.Ports?.["5432/tcp"]?.[0];
  const volume = container?.Mounts?.find((mount) => mount.Destination === "/var/lib/postgresql/data");
  const variables = container?.Config?.Env ?? [];
  if (
    container?.State?.Health?.Status !== "healthy" ||
    container?.Config?.Image !== "postgres:16-alpine" ||
    container?.Config?.Labels?.["byte.managed-by"] !== "byte-test-db" ||
    binding?.HostIp !== "127.0.0.1" || binding?.HostPort !== "5433" ||
    volume?.Name !== "byte-test-pgdata" ||
    !variables.includes("POSTGRES_USER=byte_test") ||
    !variables.includes("POSTGRES_DB=byte_test") ||
    !variables.includes(`POSTGRES_PASSWORD=${expectedPassword}`)
  ) throw new Error("Test PostgreSQL container identity, credentials, health, port, or volume did not match; refusing a database write.");
  return container;
}

export function assertTestDatabaseReady(env = process.env) {
  const local = loadLocalTestDatabaseEnvironment();
  const resolved = { ...local, ...env };
  const databaseUrl = assertTestDatabaseEnvironment(resolved);
  if (!resolved.BYTE_TEST_DIRECT_URL) throw new Error("BYTE_TEST_DIRECT_URL is missing; refusing a database write.");
  if (!resolved.BYTE_TEST_ACCOUNT_PASSWORD || resolved.BYTE_TEST_ACCOUNT_PASSWORD.length < 24) {
    throw new Error("Isolated test account password is missing; refusing a database write.");
  }
  assertTestDatabaseContainer(resolved.BYTE_TEST_POSTGRES_PASSWORD);
  return { env: resolved, databaseUrl, directUrl: resolved.BYTE_TEST_DIRECT_URL };
}
