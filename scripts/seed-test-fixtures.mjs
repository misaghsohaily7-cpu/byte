import { spawnSync } from "node:child_process";
import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";

const root = process.cwd();
const { env: testEnv, databaseUrl, directUrl } = assertTestDatabaseReady();
process.env.BYTE_TEST_DATABASE_URL = databaseUrl.toString();
process.env.BYTE_TEST_DIRECT_URL = directUrl;
process.env.DATABASE_URL = databaseUrl.toString();
process.env.DIRECT_URL = directUrl;
process.env.BYTE_TEST_POSTGRES_PASSWORD = testEnv.BYTE_TEST_POSTGRES_PASSWORD;
process.env.BYTE_TEST_ACCOUNT_PASSWORD = testEnv.BYTE_TEST_ACCOUNT_PASSWORD;
const jobs = [
  [process.execPath, ["prisma/seed-taxonomy.mjs"]],
  [process.execPath, ["prisma/seed-tag-groups.mjs"]],
  ...["p1", "p2", "p3", "p4", "p5"].map((part) => [process.execPath, ["prisma/seed-registry-p1.mjs", `prisma/data/registry-${part}.json`]]),
  ["bun", ["prisma/seed-plans.ts"]],
  [process.execPath, ["prisma/seed-test-accounts.mjs"]],
  [process.execPath, ["prisma/seed-test-memberships.mjs"]],
];

for (const [command, args] of jobs) {
  const result = spawnSync(command, args, { cwd: root, env: process.env, stdio: "inherit", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("Synthetic test fixtures are seeded in the isolated test database.");
