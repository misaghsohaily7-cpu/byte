import { spawnSync } from "node:child_process";
import path from "node:path";
import nextEnv from "@next/env";
import { assertConfiguredNeonTarget, loadNeonConfig, parsePostgresUrl, sameDatabase } from "../prisma/db-target-safety.mjs";
import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";

const root = process.cwd();
const target = process.env.BYTE_DB_TARGET;
const commandName = process.argv[2];
const beforeEnvLoad = { databaseUrl: process.env.DATABASE_URL, directUrl: process.env.DIRECT_URL };
nextEnv.loadEnvConfig(root);
const databaseUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL || databaseUrl;
if (!target) throw new Error("Set BYTE_DB_TARGET explicitly (development, staging, or production) before running a database command.");
if (!databaseUrl) throw new Error("DATABASE_URL is missing.");

const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
let args;
let executable = process.execPath;
let effectiveDatabaseUrl = databaseUrl;
let effectiveDirectUrl = directUrl;

switch (commandName) {
  case "push":
  case "migrate-dev":
  case "seed-taxonomy":
  case "seed-tag-groups":
  case "seed-plans":
  case "seed-cook-demo":
  case "backup": {
    if (target !== "development") throw new Error(`${commandName} is limited to BYTE_DB_TARGET=development.`);
    assertConfiguredNeonTarget("development", databaseUrl, directUrl, loadNeonConfig(root));
    if (commandName === "push") args = [prismaCli, "db", "push"];
    else if (commandName === "migrate-dev") args = [prismaCli, "migrate", "dev"];
    else if (commandName === "seed-taxonomy") args = [path.join(root, "prisma", "seed-taxonomy.mjs")];
    else if (commandName === "seed-tag-groups") args = [path.join(root, "prisma", "seed-tag-groups.mjs")];
    else if (commandName === "seed-cook-demo") args = [path.join(root, "prisma", "seed-cook-demo.mjs")];
    else if (commandName === "backup") { executable = "bun"; args = [path.join(root, "prisma", "backup-pg.ts")]; }
    else { executable = "bun"; args = [path.join(root, "prisma", "seed-plans.ts")]; }
    break;
  }
  case "reset": {
    if (target !== "test" || process.env.BYTE_CONFIRM_TEST_DB_RESET !== "YES_DELETE_BYTE_TEST_DB") {
      throw new Error("Reset is disabled unless BYTE_DB_TARGET=test and BYTE_CONFIRM_TEST_DB_RESET=YES_DELETE_BYTE_TEST_DB are both explicit.");
    }
    const ready = assertTestDatabaseReady();
    effectiveDatabaseUrl = ready.databaseUrl.toString();
    effectiveDirectUrl = ready.directUrl;
    args = [prismaCli, "migrate", "reset", "--force"];
    break;
  }
  case "migrate-deploy": {
    if (target === "development") {
      assertConfiguredNeonTarget("development", databaseUrl, directUrl, loadNeonConfig(root));
      args = [prismaCli, "migrate", "deploy"];
      break;
    }
    if (!["staging", "production"].includes(target)) throw new Error("Deployment migrations require explicit BYTE_DB_TARGET=staging or production.");
    if (!beforeEnvLoad.databaseUrl || !beforeEnvLoad.directUrl) throw new Error("Deployment migration URLs must be supplied by the environment, not loaded implicitly from local env files.");
    const pooled = parsePostgresUrl(databaseUrl, "DATABASE_URL");
    const direct = parsePostgresUrl(directUrl, "DIRECT_URL");
    if (!sameDatabase(pooled, direct)) throw new Error("DATABASE_URL and DIRECT_URL must identify the same deployment database.");
    args = [prismaCli, "migrate", "deploy"];
    break;
  }
  default:
    throw new Error("Unknown guarded database command.");
}

console.log(`Database command target verified: ${target}${target === "development" ? " · allowlisted Neon development project" : ""}.`);
const result = spawnSync(executable, args, {
  cwd: root,
  env: { ...process.env, DATABASE_URL: effectiveDatabaseUrl, DIRECT_URL: effectiveDirectUrl },
  stdio: "inherit",
  shell: false,
  windowsHide: true,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
