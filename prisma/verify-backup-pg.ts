/**
 * BYTE — R3-M Step 4: BACKUP RESTORE PROOF.
 *
 * Proves the SQL artifact actually restores:
 *   1. pick the newest backups/pg/byte-pg-*.sql (or pass a path as argv[2])
 *   2. CREATE SCHEMA scratch_pgproof + CREATE TABLE (LIKE public.T INCLUDING ALL)
 *      — LIKE copies columns/defaults/NOT NULL (FKs are intentionally NOT
 *        copied: the proof validates ROW fidelity, not the FK graph)
 *   3. replay every INSERT rewritten "public". → "scratch_pgproof". in ONE tx
 *   4. compare row counts public vs scratch per table
 *   5. DROP SCHEMA scratch_pgproof CASCADE — zero residue in public
 *
 * Run: bun run db:backup-verify            (newest dump)
 *      bun prisma/verify-backup-pg.ts backups/pg/byte-pg-<ts>.sql
 */
import { PrismaClient } from "@prisma/client";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SCRATCH = "scratch_pgproof";
const BACKUP_DIR = join(process.cwd(), "backups", "pg");

const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (!url.startsWith("postgresql")) {
  console.error("FATAL: DATABASE_URL/DIRECT_URL is not postgresql — refusing to run.");
  process.exit(1);
}
const db = new PrismaClient({
  datasources: { db: { url } },
  log: ["error"],
});

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

async function main() {
  const started = Date.now();

  /* 1 — dump file ------------------------------------------------------ */
  const argPath = process.argv[2];
  const sqlPath =
    argPath ??
    join(
      BACKUP_DIR,
      readdirSync(BACKUP_DIR)
        .filter((f) => f.startsWith("byte-pg-") && f.endsWith(".sql"))
        .sort()
        .reverse()[0] ?? "",
    );
  if (!argPath && !sqlPath.endsWith(".sql")) throw new Error("no byte-pg-*.sql found in backups/pg");
  console.log(`restore-proof target: ${sqlPath}`);

  /* 2 — catalog inventory ---------------------------------------------- */
  const tables = (
    await db.$queryRawUnsafe<{ name: string }[]>(
      `SELECT c.relname AS name
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY c.relname`,
    )
  ).map((r) => r.name);

  /* 3 — scratch schema with LIKE-clones --------------------------------- */
  await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${q(SCRATCH)} CASCADE`);
  await db.$executeRawUnsafe(`CREATE SCHEMA ${q(SCRATCH)}`);
  for (const t of tables) {
    await db.$executeRawUnsafe(
      `CREATE TABLE ${q(SCRATCH)}.${q(t)} (LIKE ${q("public")}.${q(t)} INCLUDING ALL)`,
    );
  }

  /* 4 — replay in ONE transaction --------------------------------------- */
  const stmts = readFileSync(sqlPath, "utf8")
    .split("\n")
    .filter((l) => l.startsWith("INSERT "))
    .map((l) => l.replace(`INSERT INTO ${q("public")}.`, `INSERT INTO ${q(SCRATCH)}.`));
  if (stmts.length === 0) throw new Error("dump contains zero INSERT statements");
  await db.$transaction(
    async (tx) => {
      for (let i = 0; i < stmts.length; i++) {
        await tx.$executeRawUnsafe(stmts[i]);
      }
    },
    {
      // same Neon-RTT rationale as the dump script (default 5s → P2028)
      maxWait: 30_000,
      timeout: 180_000,
    },
  );

  /* 5 — row-count parity public vs scratch ------------------------------- */
  let fails = 0;
  console.log(`--- row counts (public vs ${SCRATCH}) ---`);
  for (const t of tables) {
    const a = (
      await db.$queryRawUnsafe<{ n: bigint }[]>(
        `SELECT count(*) AS n FROM ${q("public")}.${q(t)}`,
      )
    )[0].n;
    const b = (
      await db.$queryRawUnsafe<{ n: bigint }[]>(
        `SELECT count(*) AS n FROM ${q(SCRATCH)}.${q(t)}`,
      )
    )[0].n;
    const ok = a === b;
    if (!ok) fails++;
    console.log(
      `  ${t.padEnd(16)} ${String(a).padStart(4)} vs ${String(b).padStart(4)}  ${ok ? "OK" : "MISMATCH"}`,
    );
  }

  /* 6 — zero-residue teardown -------------------------------------------- */
  await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${q(SCRATCH)} CASCADE`);
  const residue = await db.$queryRawUnsafe<{ n: bigint }[]>(
    `SELECT count(*) AS n FROM pg_namespace WHERE nspname = '${SCRATCH}'`,
  );
  console.log(`scratch schema dropped (residue check: ${residue[0].n === BigInt(0) ? "clean" : "RESIDUE!"})`);

  if (fails > 0) throw new Error(`${fails} table(s) mismatched — backup artifact is NOT trustworthy`);
  console.log(`RESTORE PROOF PASS (${stmts.length} statements, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
}

main()
  .catch((e) => {
    console.error("RESTORE PROOF FAIL:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
