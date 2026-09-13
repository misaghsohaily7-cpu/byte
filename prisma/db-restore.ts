/**
 * BK1 — FULL RESTORE DRILL (db:restore).
 *
 * Proves the newest backups/byte-*.dump (or argv[2]) actually restores:
 *   1. drop + recreate SCRATCH database byte_restore (WITH (FORCE); the live
 *      byte DB is NEVER a target — only read for counts)
 *   2. pg_restore the archive into byte_restore
 *   3. catalog-driven row-count diff: every public table, byte vs byte_restore
 *   4. print the parity table; exit non-zero on ANY mismatch
 *   5. drop byte_restore (KEEP_RESTORE=1 skips this for debugging)
 *
 * Run: bun prisma/db-restore.ts   (or: npm run db:restore)
 */
import { join } from "node:path";
import { CONTAINER, dbInfo, docker, dockerCp, newest, psql, stamp } from "./db-lib";

const SCRATCH = "byte_restore";
const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

const info = dbInfo();

function fail(msg: string): never {
  console.error(`RESTORE DRILL FAIL: ${msg}`);
  dropScratch();
  process.exit(1);
}

function dropScratch() {
  if (process.env.KEEP_RESTORE === "1") {
    console.log(`(KEEP_RESTORE=1 — leaving ${SCRATCH} in place for inspection)`);
    return;
  }
  const r = psql("postgres", `DROP DATABASE IF EXISTS ${q(SCRATCH)} WITH (FORCE)`, info);
  console.log(r.status === 0 ? `scratch db ${SCRATCH} dropped` : `WARNING: could not drop ${SCRATCH}`);
}

function tableList(): string[] {
  const r = psql(
    info.db,
    `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname`,
    info,
  );
  if (r.status !== 0) throw new Error("could not list tables from live DB");
  return r.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
}

function countsFor(dbName: string, tables: string[]): Map<string, number> {
  const sql = tables.map((t) => `SELECT '${t.replace(/'/g, "''")}' AS tbl, count(*) AS n FROM ${q("public")}.${q(t)}`).join(" UNION ALL ");
  const r = psql(dbName, sql, info);
  if (r.status !== 0) throw new Error(`count query failed on ${dbName}`);
  const out = new Map<string, number>();
  for (const line of r.stdout.split("\n")) {
    const [tbl, n] = line.split("|");
    if (tbl && n) out.set(tbl.trim(), Number(n.trim()));
  }
  return out;
}

function main() {
  const dumpPath = process.argv[2] ?? newest(join(process.cwd(), "backups"), "byte-", ".dump");
  if (!dumpPath) {
    console.error("RESTORE DRILL FAIL: no backups/byte-*.dump found — run db:backup first");
    process.exit(1);
  }
  console.log(`restore drill target: ${dumpPath}  →  scratch db "${SCRATCH}" (live "${info.db}" untouched)`);

  // 1 — fresh scratch DB
  const admin = docker(
    ["sh", "-c", `psql -U ${info.user} -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS ${SCRATCH} WITH (FORCE)' -c 'CREATE DATABASE ${SCRATCH}'`],
    { env: { PGPASSWORD: info.password } },
  );
  if (admin.status !== 0) fail("could not create scratch database");

  // 2 — restore
  const inContainer = `/tmp/restore-${stamp()}-${process.pid}.dump`;
  const cp = dockerCp(dumpPath, `${CONTAINER}:${inContainer}`);
  if (cp.status !== 0) fail("docker cp of dump into container failed");
  const res = docker(
    ["pg_restore", "-U", info.user, "-d", SCRATCH, "--no-owner", "--no-privileges", inContainer],
    { env: { PGPASSWORD: info.password } },
  );
  docker(["sh", "-c", `rm -f ${inContainer}`]);
  if (res.status !== 0) fail(`pg_restore exited ${res.status}`);
  console.log("pg_restore completed cleanly");

  // 3 — count parity across EVERY public table (catalog-driven)
  let tables: string[];
  try {
    tables = tableList();
  } catch (e) {
    fail(String(e));
  }
  let live: Map<string, number>;
  let restored: Map<string, number>;
  try {
    live = countsFor(info.db, tables);
    restored = countsFor(SCRATCH, tables);
  } catch (e) {
    fail(String(e));
  }

  console.log(`--- row-count parity: ${info.db} vs ${SCRATCH} (${tables.length} tables) ---`);
  let mismatches = 0;
  let total = 0;
  for (const t of tables) {
    const a = live.get(t) ?? -1;
    const b = restored.get(t) ?? -1;
    const ok = a === b;
    if (!ok) mismatches++;
    total += a > 0 ? a : 0;
    console.log(`  ${t.padEnd(22)} ${String(a).padStart(5)} vs ${String(b).padStart(5)}  ${ok ? "OK" : "MISMATCH"}`);
  }
  console.log(`  ${"(TOTAL ROWS)".padEnd(22)} ${String(total).padStart(5)}`);

  if (mismatches > 0) fail(`${mismatches} table(s) mismatched — dump is NOT trustworthy`);
  dropScratch();
  console.log(`RESTORE DRILL PASS — ${tables.length} tables, ${total} rows, zero mismatches`);
}

try {
  main();
} catch (e) {
  fail(String(e));
}
