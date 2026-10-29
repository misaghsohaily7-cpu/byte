import { spawnSync } from "node:child_process";
import path from "node:path";
import nextEnv from "@next/env";

const root = process.cwd();
const target = process.env.BYTE_DB_TARGET;
const commandName = process.argv[2];
const beforeEnvLoad = {
  databaseUrl: process.env.DATABASE_URL,
  directUrl: process.env.DIRECT_URL,
};
nextEnv.loadEnvConfig(root);

const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL || databaseUrl;
if (!target) throw new Error("Set BYTE_DB_TARGET explicitly (development, staging, or production) before running a database command.");
if (!databaseUrl) throw new Error("DATABASE_URL is missing.");

function parse(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${label} is not a valid database URL.`); }
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error(`${label} must use PostgreSQL.`);
  return { url, host: url.hostname, port: url.port || "5432", database: decodeURIComponent(url.pathname.slice(1)) };
}

function localPostgres(containerName, port) {
  const result = spawnSync("docker", ["inspect", containerName], { cwd: root, encoding: "utf8", windowsHide: true });
  if (result.status !== 0) throw new Error(`Expected local PostgreSQL container ${containerName} was not found.`);
  const item = JSON.parse(result.stdout)[0];
  const bindings = item?.HostConfig?.PortBindings?.["5432/tcp"] ?? [];
  const mount = item?.Mounts?.find((entry) => entry.Destination === "/var/lib/postgresql/data");
  if (
    item?.State?.Health?.Status !== "healthy" ||
    !["127.0.0.1", "localhost"].includes(bindings[0]?.HostIp) ||
    bindings[0]?.HostPort !== port ||
    !mount?.Name
  ) throw new Error(`Local PostgreSQL ${containerName} health, port, or named volume did not match.`);
}

function assertSameLocal(urlInfo, otherInfo, label) {
  if (!["127.0.0.1", "localhost"].includes(urlInfo.host) || urlInfo.port !== "5432" || urlInfo.database !== "byte") {
    throw new Error(`${label} must point to the local development database byte on port 5432.`);
  }
  if (urlInfo.host !== otherInfo.host || urlInfo.port !== otherInfo.port || urlInfo.database !== otherInfo.database) {
    throw new Error("DATABASE_URL and DIRECT_URL must identify the same local database for this command.");
  }
}

const db = parse(databaseUrl, "DATABASE_URL");
const direct = parse(directUrl, "DIRECT_URL");
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
const node = process.execPath;
let args;
let executable = node;

switch (commandName) {
  case "push":
  case "migrate-dev":
  case "seed-taxonomy":
  case "seed-tag-groups":
  case "seed-plans":
  case "seed-cook-demo": {
    if (target !== "development") throw new Error(`${commandName} is limited to BYTE_DB_TARGET=development; use the explicit staging or release process for other environments.`);
    assertSameLocal(db, direct, "DATABASE_URL");
    localPostgres("byte-postgres", "5432");
    if (commandName === "push") args = [prismaCli, "db", "push"];
    else if (commandName === "migrate-dev") args = [prismaCli, "migrate", "dev"];
    else if (commandName === "seed-taxonomy") args = [path.join(root, "prisma", "seed-taxonomy.mjs")];
    else if (commandName === "seed-tag-groups") args = [path.join(root, "prisma", "seed-tag-groups.mjs")];
    else if (commandName === "seed-cook-demo") args = [path.join(root, "prisma", "seed-cook-demo.mjs")];
    else { executable = "bun"; args = ["run", path.join(root, "prisma", "seed-plans.ts")]; }
    break;
  }
  case "reset": {
    if (target !== "test" || process.env.BYTE_CONFIRM_TEST_DB_RESET !== "YES_DELETE_BYTE_TEST_DB") {
      throw new Error("Reset is disabled unless the isolated test target and BYTE_CONFIRM_TEST_DB_RESET=YES_DELETE_BYTE_TEST_DB are both explicit.");
    }
    if (process.env.BYTE_TEST_DATABASE_URL !== databaseUrl) throw new Error("Reset must target BYTE_TEST_DATABASE_URL, never DATABASE_URL from the app environment.");
    const testUrl = new URL(process.env.BYTE_TEST_DATABASE_URL);
    if (testUrl.hostname !== "127.0.0.1" || testUrl.port !== "5433" || testUrl.pathname !== "/byte_test" || testUrl.username !== "byte_test") {
      throw new Error("The reset destination is not the isolated byte_test database.");
    }
    localPostgres("byte-test-postgres", "5433");
    args = [prismaCli, "migrate", "reset", "--force"];
    break;
  }
  case "migrate-deploy": {
    if (!["staging", "production"].includes(target)) throw new Error("Deployment migrations require explicit BYTE_DB_TARGET=staging or production.");
    if (!beforeEnvLoad.databaseUrl || !beforeEnvLoad.directUrl) throw new Error("Deployment migration URLs must be supplied by the environment, not loaded implicitly from a local .env file.");
    if (db.host === "127.0.0.1" || db.host === "localhost" || direct.host === "127.0.0.1" || direct.host === "localhost") {
      throw new Error("A production or staging migration must not target localhost.");
    }
    if (db.host !== direct.host || db.database !== direct.database) throw new Error("DATABASE_URL and DIRECT_URL must identify the same deployment database.");
    args = [prismaCli, "migrate", "deploy"];
    break;
  }
  default:
    throw new Error("Unknown guarded database command.");
}

console.log(`Database command target verified: ${target}${target === "development" ? " · local byte PostgreSQL" : ""}.`);
const result = spawnSync(executable, args, {
  cwd: root,
  env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl },
  stdio: "inherit",
  shell: false,
  windowsHide: true,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
