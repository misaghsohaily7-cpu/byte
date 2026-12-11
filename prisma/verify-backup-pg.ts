/**
 * Restore the data-only Prisma snapshot into a temporary schema on the
 * isolated Neon `byte_test` database and compare every table row count with
 * its paired JSON manifest. This is a data replay proof, not a full DDL/role,
 * extension, media, or provider disaster-recovery drill.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { PrismaClient } from "@prisma/client";
import { assertTestDatabaseReady } from "./test-db-safety.mjs";

const BACKUP_DIR = resolve(process.cwd(), "backups", "pg");
const q = (id: string) => `"${id.replace(/"/g, '""')}"`;
const { directUrl } = assertTestDatabaseReady();
const url = new URL(directUrl);
if (process.env.BYTE_DB_TARGET !== "test" || decodeURIComponent(url.pathname.slice(1)) !== "byte_test") {
  throw new Error("Restore verification is allowed only on the dedicated Neon byte_test database.");
}
const db = new PrismaClient({ datasources: { db: { url: directUrl } }, log: ["error"] });

async function main() {
  const arg = process.argv[2];
  const sqlPath = arg ? resolve(arg) : join(BACKUP_DIR, (readdirSync(BACKUP_DIR)
    .filter((file) => /^byte-pg-.+\.sql$/.test(file)).sort().reverse()[0] ?? ""));
  if (!sqlPath || !sqlPath.startsWith(BACKUP_DIR + sep) || !existsSync(sqlPath)) {
    throw new Error("No matching logical SQL backup found under backups/pg; run pnpm db:backup first.");
  }
  const jsonPath = sqlPath.replace(/\.sql$/i, ".json");
  if (!existsSync(jsonPath)) throw new Error("Matching JSON backup is missing.");
  const snapshot = JSON.parse(readFileSync(jsonPath, "utf8")) as { rows?: Record<string, unknown[]>; meta?: { tables?: Record<string, number> } };
  if (!snapshot.rows || !snapshot.meta?.tables) throw new Error("Backup JSON is missing its data or table counts.");

  const actualDb = await db.$queryRaw<{ database: string; role: string }[]>`SELECT current_database() AS database, current_user AS role`;
  const expectedRole = decodeURIComponent(url.username);
  if (actualDb[0]?.database !== "byte_test" || actualDb[0]?.role !== expectedRole) {
    throw new Error("Restore verification connected to an unexpected database or role.");
  }

  const backupTables = Object.keys(snapshot.rows).sort();
  const liveTables = (await db.$queryRaw<{ name: string }[]>`
    SELECT c.relname AS name
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname
  `).map((row) => row.name);
  const missing = backupTables.filter((name) => !liveTables.includes(name));
  if (missing.length) throw new Error(`Test schema is missing migrated tables: ${missing.join(", ")}`);

  // A restore drill must use an empty application database. Prisma history
  // may exist because migrations provision the table definitions.
  for (const table of liveTables) {
    if (table === "_prisma_migrations") continue;
    const [result] = await db.$queryRawUnsafe<{ hasRows: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM ${q("public")}.${q(table)}) AS "hasRows"`,
    );
    if (result?.hasRows) throw new Error(`Restore requires an empty test database; ${table} contains data.`);
  }

  const scratch = `byte_restore_${process.pid}_${Date.now()}`;
  const scratchQ = q(scratch);
  let created = false;
  try {
    await db.$executeRawUnsafe(`CREATE SCHEMA ${scratchQ}`);
    created = true;
    for (const table of backupTables) {
      await db.$executeRawUnsafe(`CREATE TABLE ${scratchQ}.${q(table)} (LIKE ${q("public")}.${q(table)} INCLUDING ALL)`);
    }

    const statements = readFileSync(sqlPath, "utf8").split(/\r?\n/)
      .filter((line) => line.startsWith('INSERT INTO "public".'))
      .map((line) => line.replace('INSERT INTO "public".', `INSERT INTO ${scratchQ}.`));
    const expectedTotal = Object.values(snapshot.meta.tables).reduce((sum, count) => sum + count, 0);
    if (statements.length !== expectedTotal) throw new Error(`SQL artifact has ${statements.length} INSERTs; JSON expects ${expectedTotal} rows.`);

    // Keep one network round-trip instead of one per row. On a remote Neon
    // endpoint thousands of individual INSERT calls would turn this proof
    // into a multi-hour drill. A uniquely delimited DO block still executes
    // each checked logical-backup statement transactionally on PostgreSQL.
    const delimiter = `$byte_restore_${process.pid}_${Date.now()}$`;
    const replay = `DO ${delimiter} BEGIN\n${statements.join("\n")}\nEND ${delimiter};`;
    await db.$transaction(
      async (tx) => { await tx.$executeRawUnsafe(replay); },
      { maxWait: 30_000, timeout: 600_000 },
    );

    let failures = 0;
    let totalRows = 0;
    for (const table of backupTables) {
      const expected = snapshot.meta.tables[table];
      if (expected !== snapshot.rows[table].length) throw new Error(`JSON row manifest is inconsistent for ${table}.`);
      const count = await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM ${scratchQ}.${q(table)}`);
      const restored = Number(count[0].n);
      totalRows += expected;
      if (restored !== expected) failures++;
      console.log(`  ${table.padEnd(28)} ${String(expected).padStart(5)} expected / ${String(restored).padStart(5)} restored ${restored === expected ? "OK" : "MISMATCH"}`);
    }
    if (failures) throw new Error(`${failures} table counts did not match the backup manifest.`);
    console.log(`DATA RESTORE PROOF PASS — ${backupTables.length} tables, ${totalRows} rows replayed into isolated schema.`);
    console.log("Scope: data and table row counts only; full provider/DDL/media disaster recovery is not proven by this check.");
  } finally {
    if (created && process.env.KEEP_RESTORE !== "1") {
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${scratchQ} CASCADE`);
      const residue = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM pg_namespace WHERE nspname = ${scratch}`;
      if (residue[0]?.n !== BigInt(0)) throw new Error("Temporary restore schema cleanup left residue.");
      console.log("Temporary restore schema removed; no test database tables were overwritten.");
    } else if (created) {
      console.log(`KEEP_RESTORE=1; retained temporary schema ${scratch} for inspection.`);
    }
  }
}

main().catch((error) => {
  console.error("DATA RESTORE PROOF FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
