import { spawnSync } from "node:child_process";
import nextEnv from "@next/env";
import { assertTestDatabaseReady } from "./test-db-safety.mjs";

function parseDatabaseUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${label} is missing or invalid; refusing a database write.`); }
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error(`${label} must use PostgreSQL; refusing a database write.`);
  return { url, host: url.hostname, port: url.port || "5432", database: decodeURIComponent(url.pathname.slice(1)) };
}

function assertLocalDevelopmentContainer(info) {
  const result = spawnSync("docker", ["inspect", "byte-postgres"], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) throw new Error("Could not verify byte-postgres; refusing a database write.");
  let container;
  try { container = JSON.parse(result.stdout)[0]; } catch { throw new Error("Could not parse byte-postgres identity; refusing a database write."); }
  const binding = container?.NetworkSettings?.Ports?.["5432/tcp"]?.[0];
  const volume = container?.Mounts?.find((mount) => mount.Destination === "/var/lib/postgresql/data");
  const variables = container?.Config?.Env ?? [];
  let password;
  try { password = decodeURIComponent(info.url.password); } catch { throw new Error("DATABASE_URL password is invalid; refusing a database write."); }
  if (
    container?.State?.Health?.Status !== "healthy" ||
    !String(container?.Config?.Image ?? "").startsWith("postgres:16") ||
    binding?.HostIp !== "127.0.0.1" || binding?.HostPort !== "5432" ||
    volume?.Name !== "byte-pgdata" ||
    !variables.includes("POSTGRES_USER=" + info.url.username) ||
    !variables.includes("POSTGRES_DB=byte") ||
    !variables.includes("POSTGRES_PASSWORD=" + password)
  ) throw new Error("Development database container, credentials, health, port, or persistent volume did not match; refusing a database write.");
}

export function assertDatabaseWriteTarget() {
  nextEnv.loadEnvConfig(process.cwd());
  const target = process.env.BYTE_DB_TARGET;
  if (target === "test") {
    const ready = assertTestDatabaseReady();
    process.env.DATABASE_URL = ready.databaseUrl.toString();
    process.env.DIRECT_URL = ready.directUrl;
    return target;
  }
  if (target !== "development") throw new Error("Set BYTE_DB_TARGET=development or test explicitly before running a database seed; staging/production seeds are disabled by this guard.");

  const database = parseDatabaseUrl(process.env.DATABASE_URL, "DATABASE_URL");
  const direct = parseDatabaseUrl(process.env.DIRECT_URL || process.env.DATABASE_URL, "DIRECT_URL");
  if (
    !["127.0.0.1", "localhost"].includes(database.host) || database.port !== "5432" || database.database !== "byte" ||
    database.host !== direct.host || database.port !== direct.port || database.database !== direct.database ||
    database.url.username !== direct.url.username || database.url.password !== direct.url.password
  ) throw new Error("Development seed URLs must identify the local byte database on port 5432; refusing a database write.");
  assertLocalDevelopmentContainer(database);
  process.env.DATABASE_URL = database.url.toString();
  process.env.DIRECT_URL = direct.url.toString();
  return target;
}
