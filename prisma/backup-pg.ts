/**
 * BYTE — R3-M Step 4: PostgreSQL LOGICAL BACKUP (no pg_dump binary in sandbox).
 *
 * Pure-Prisma replacement for `pg_dump -Fc`:
 *   1. backups/pg/byte-pg-<ts>.json  — full-fidelity snapshot (BigInt marked)
 *   2. backups/pg/byte-pg-<ts>.sql   — replayable dump, ONE statement per line,
 *      E'' escaped, schema-qualified, FK-safe table order (topo sort from
 *      pg_constraint; self-FKs like Category.parentId ordered parents-first)
 *
 * Design notes:
 * - Table + column inventory read from the Postgres CATALOG (information_schema
 *   / pg_class), so future R4 models are picked up with zero script changes.
 * - All reads run inside ONE interactive transaction → consistent snapshot.
 * - Uses DIRECT_URL (fallback DATABASE_URL) — steadiest connection for a
 *   multi-read transaction; the app's pooled URL stays untouched.
 * - Rotation: keep last 10 per artifact type. backups/ is gitignored (Task 25).
 *
 * Run: bun run db:backup        (dev.sh passes the real URLs at spawn level)
 *      DATABASE_URL='postgresql://…' bun prisma/backup-pg.ts
 */
import { PrismaClient } from "@prisma/client";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BACKUP_DIR = join(process.cwd(), "backups", "pg");
const KEEP = 10;

const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (!url.startsWith("postgresql")) {
  console.error("FATAL: DATABASE_URL/DIRECT_URL is not postgresql — refusing to run.");
  process.exit(1);
}
const db = new PrismaClient({
  datasources: { db: { url } },
  log: ["error"],
});

type Row = Record<string, unknown>;

const escE = (s: string): string =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");

/** SQL literal emitter — keeps every INSERT on ONE line (replay-safe split). */
function sqlValue(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`non-finite number: ${v}`);
    return String(v);
  }
  if (typeof v === "bigint") return String(v);
  if (typeof v === "string") return `E'${escE(v)}'`;
  if (v instanceof Date) return `E'${v.toISOString()}'`;
  if (Buffer.isBuffer(v)) return `E'\\\\x${v.toString("hex")}'`;
  // json/jsonb columns arrive pre-parsed — re-stringify (json input is text)
  return `E'${escE(JSON.stringify(v))}'`;
}

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

async function main() {
  const started = Date.now();

  /* 1 — inventory from the catalog ---------------------------------- */
  const tables = (
    await db.$queryRawUnsafe<{ name: string }[]>(
      `SELECT c.relname AS name
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY c.relname`,
    )
  ).map((r) => r.name);
  if (tables.length === 0) throw new Error("no tables in public schema — aborting");

  const fks = await db.$queryRawUnsafe<{ child: string; parent: string }[]>(
    `SELECT ch.relname AS child, pe.relname AS parent
       FROM pg_constraint con
       JOIN pg_class ch ON ch.oid = con.conrelid
       JOIN pg_class pe ON pe.oid = con.confrelid
       JOIN pg_namespace n ON n.oid = con.connamespace
      WHERE con.contype = 'f' AND n.nspname = 'public'`,
  );

  const columns = new Map<string, string[]>();
  for (const t of tables) {
    const cols = await db.$queryRawUnsafe<{ column_name: string }[]>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position`,
      t,
    );
    columns.set(t, cols.map((c) => c.column_name));
  }

  /* 2 — topological order (children after parents; self-edges ignored) */
  const deps = new Map<string, Set<string>>(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fks) {
    if (child !== parent && deps.has(child) && deps.has(parent)) {
      deps.get(child)!.add(parent); // child waits for parent
    }
  }
  const ordered: string[] = [];
  const done = new Set<string>();
  let pending = [...tables];
  while (pending.length) {
    const ready = pending.filter((t) => [...deps.get(t)!].every((d) => done.has(d)));
    if (ready.length === 0) throw new Error(`FK cycle among: ${pending.join(", ")}`);
    for (const t of ready) {
      done.add(t);
      ordered.push(t);
    }
    pending = pending.filter((t) => !done.has(t));
  }

  /* 3 — consistent-snapshot dump in ONE transaction ------------------- */
  const rows = new Map<string, Row[]>();
  await db.$transaction(
    async (tx) => {
      for (const t of ordered) {
        const cols = columns.get(t)!;
        // deterministic row order: parents-first for self-FK tables
        // (Category.parentId), else by every column (m2m join tables have
        // no "id" — only A/B — so "ORDER BY id" would 42703)
        const order = cols.includes("parentId")
          ? `"parentId" ASC NULLS FIRST, ${cols.map(q).join(", ")}`
          : cols.map(q).join(", ");
        const rs = await tx.$queryRawUnsafe<Row[]>(
          `SELECT * FROM ${q("public")}.${q(t)} ORDER BY ${order}`,
        );
        rows.set(t, rs);
      }
    },
    // Neon RTT × ~20 catalog+data round-trips blows past Prisma's 5s default
    // (P2028 "Transaction not found") — generous explicit limits instead.
    { isolationLevel: "RepeatableRead", maxWait: 30_000, timeout: 120_000 },
  );

  /* 4 — artifacts ----------------------------------------------------- */
  mkdirSync(BACKUP_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const counts: Record<string, number> = {};
  for (const t of ordered) counts[t] = rows.get(t)!.length;
  const pgVersion = (
    await db.$queryRawUnsafe<{ version: string }[]>("SELECT version() AS version")
  )[0].version;

  // 4a — JSON snapshot (BigInt is not JSON-native → {"$bigint": "…"})
  const jsonPath = join(BACKUP_DIR, `byte-pg-${ts}.json`);
  writeFileSync(
    jsonPath,
    JSON.stringify(
      {
        meta: {
          artifact: "BYTE PostgreSQL logical backup (JSON snapshot)",
          takenAt: new Date().toISOString(),
          connection: "DIRECT_URL",
          pgVersion,
          tables: counts,
          note: "BigInt values are marked {\"$bigint\":\"…\"}; Dates are ISO strings. The .sql sibling file is the replayable restore artifact.",
        },
        rows: Object.fromEntries(
          [...rows.entries()].map(([t, rs]) => [
            t,
            rs.map((r) =>
              Object.fromEntries(
                Object.entries(r).map(([k, v]) => [
                  k,
                  typeof v === "bigint" ? { $bigint: String(v) } : v,
                ]),
              ),
            ),
          ]),
        ),
      },
      null,
      2,
    ),
  );

  // 4b — SQL replay dump (one statement per line, FK-safe order)
  const sqlPath = join(BACKUP_DIR, `byte-pg-${ts}.sql`);
  const out: string[] = [
    `-- BYTE PostgreSQL logical backup ${ts}`,
    `-- ${pgVersion}`,
    `-- ONE statement per line; replay order is FK-safe; self-FK rows parents-first.`,
    `-- Restore via psql or the Neon SQL console (tables must exist with matching schema).`,
    ``,
  ];
  for (const t of ordered) {
    const cols = columns.get(t)!;
    const colList = cols.map(q).join(", ");
    for (const r of rows.get(t)!) {
      const vals = cols.map((c) => sqlValue(r[c])).join(", ");
      out.push(`INSERT INTO ${q("public")}.${q(t)} (${colList}) VALUES (${vals});`);
    }
  }
  writeFileSync(sqlPath, out.join("\n") + "\n");

  /* 5 — rotation (keep last KEEP per extension) ----------------------- */
  let pruned = 0;
  for (const ext of process.env.BYTE_BACKUP_PRESERVE_ALL === "1" ? [] : [".json", ".sql"]) {
    const files = readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith("byte-pg-") && f.endsWith(ext))
      .sort()
      .reverse();
    for (const old of files.slice(KEEP)) {
      rmSync(join(BACKUP_DIR, old));
      pruned++;
    }
  }

  /* 6 — self-check: re-read artifacts --------------------------------- */
  const jsonOk = JSON.parse(readFileSync(jsonPath, "utf8")).meta.artifact.includes("JSON");
  const sqlLines = readFileSync(sqlPath, "utf8").split("\n").filter((l) => l.startsWith("INSERT"));
  const totalRows = [...rows.values()].reduce((n, rs) => n + rs.length, 0);
  if (!jsonOk) throw new Error("JSON snapshot failed self-check");
  if (sqlLines.length !== totalRows) throw new Error("SQL dump line count mismatch");

  console.log(`PG backup OK (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  for (const t of ordered) console.log(`  ${t.padEnd(16)} ${String(counts[t]).padStart(4)} rows`);
  console.log(`  total           ${String(totalRows).padStart(4)} rows`);
  console.log(`  ${jsonPath}`);
  console.log(`  ${sqlPath}`);
  console.log(`  rotation: keep ${KEEP}${pruned ? ` (pruned ${pruned})` : ""}`);
}

main()
  .catch((e) => {
    console.error("PG backup FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
