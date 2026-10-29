import { spawnSync } from "node:child_process";
import path from "node:path";
import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";

const root = process.cwd();

if (!process.argv[2]) throw new Error("Pass the test command after the script name.");
const { env: testEnv, databaseUrl: testUrl, directUrl: testDirectUrl } = assertTestDatabaseReady();

const args = process.argv.slice(2);
const [command, ...commandArgs] = args;
console.log("Using isolated PostgreSQL test database at 127.0.0.1:5433/byte_test.");
const childEnv = { ...testEnv, DATABASE_URL: testUrl, DIRECT_URL: testDirectUrl, BYTE_DB_TARGET: "test", BYTE_DB_CONNECTION_LIMIT: "2" };
if (!(commandArgs.includes("migrate") && commandArgs.includes("deploy"))) {
  const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
  const status = spawnSync(process.execPath, [prismaCli, "migrate", "status"], { cwd: root, env: childEnv, stdio: "inherit", windowsHide: true });
  if (status.error) throw status.error;
  if (status.status !== 0) throw new Error("Test database migration status is not clean; run pnpm db:test:prepare before tests.");
}
const result = spawnSync(command, commandArgs, {
  cwd: root,
  env: childEnv,
  stdio: "inherit",
  shell: false,
  windowsHide: true,
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
