import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { expectedNeonTestUrls, loadNeonConfig, parsePostgresUrl } from "../prisma/db-target-safety.mjs";

const root = process.cwd();
const config = loadNeonConfig(root);
const envPath = path.join(root, ".env.test.local");
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
const parseEnv = (text) => Object.fromEntries(text.split(/\r?\n/).flatMap((line) => {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  return m ? [[m[1], m[2].replace(/^(["'])(.*)\1$/, "$2")]] : [];
}));
const quoteIdentifier = (value) => `"${value.replace(/"/g, '""')}"`;

if (!existsSync(prismaCli) || !existsSync(path.join(root, "node_modules", ".prisma", "client", "index.js"))) {
  throw new Error("Prisma dependencies/client are missing; run pnpm install --frozen-lockfile first.");
}
const urls = expectedNeonTestUrls(config);
const source = urls.sourceDirect;
if (source.database === "byte_test") throw new Error("The Neon test source database cannot itself be byte_test.");

let accountPassword;
if (existsSync(envPath)) accountPassword = parseEnv(readFileSync(envPath, "utf8")).BYTE_TEST_ACCOUNT_PASSWORD;
if (!accountPassword || accountPassword.length < 24) accountPassword = randomBytes(32).toString("base64url");

// Provision only a new, empty database in the separate Neon test project.
// The existing test project's `neondb` copy (including its user records) is
// never migrated, seeded, truncated, or used as the test target.
const provisioner = new PrismaClient({ datasources: { db: { url: source.url.toString() } }, log: ["error"] });
try {
  const identity = (await provisioner.$queryRaw`SELECT current_database() AS database, current_user AS role`)[0];
  if (identity.database !== source.database || identity.role !== source.user) {
    throw new Error("Neon test provisioning connection identity did not match the configured test endpoint.");
  }
  const found = await provisioner.$queryRaw`SELECT datname FROM pg_database WHERE datname = 'byte_test'`;
  if (found.length === 0) {
    await provisioner.$executeRawUnsafe(`CREATE DATABASE ${quoteIdentifier("byte_test")} OWNER ${quoteIdentifier(source.user)}`);
    console.log("Created the isolated empty byte_test database in the Neon test project.");
  }
} finally {
  await provisioner.$disconnect();
}

const testPooled = urls.pooled.toString();
const testDirect = urls.direct.toString();
const testEnv = {
  BYTE_TEST_DATABASE_URL: testPooled,
  BYTE_TEST_DIRECT_URL: testDirect,
  BYTE_TEST_ACCOUNT_PASSWORD: accountPassword,
};
writeFileSync(envPath, [
  "# Generated for the dedicated empty Neon test database. Never commit this file.",
  `BYTE_TEST_DATABASE_URL=${testPooled}`,
  `BYTE_TEST_DIRECT_URL=${testDirect}`,
  `BYTE_TEST_ACCOUNT_PASSWORD=${accountPassword}`,
  "",
].join("\n"), { encoding: "utf8", mode: 0o600 });

const db = new PrismaClient({ datasources: { db: { url: testDirect } }, log: ["error"] });
try {
  const tables = await db.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;
  const hasMigrationHistory = tables.some((table) => table.table_name === "_prisma_migrations");
  if (tables.length > 0 && !hasMigrationHistory) {
    throw new Error("byte_test contains tables without Prisma migration history; preserving it and refusing to migrate.");
  }
  const identity = (await db.$queryRaw`SELECT current_database() AS database, current_user AS role`)[0];
  const expected = parsePostgresUrl(testDirect, "isolated test direct URL");
  if (identity.database !== "byte_test" || identity.role !== expected.user) {
    throw new Error("Connected database is not the isolated Neon byte_test target.");
  }
} finally {
  await db.$disconnect();
}

console.log("Applying the committed migrations to the isolated Neon byte_test database.");
const migrated = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
  cwd: root,
  env: { ...process.env, ...config, ...testEnv, NODE_ENV: "test", DATABASE_URL: testPooled, DIRECT_URL: testDirect, BYTE_DB_TARGET: "test" },
  stdio: "inherit",
  windowsHide: true,
});
if (migrated.error) throw migrated.error;
if (migrated.status !== 0) process.exit(migrated.status ?? 1);
console.log("Isolated Neon test database is ready. Test credentials remain in ignored local env files.");
