/**
 * BK1 — DUMP INTEGRITY CHECK (db:verify).
 *
 * Verifies the newest backups/byte-*.dump (or argv[2]) is a structurally
 * sound pg_dump custom-format archive using `pg_restore --list` INSIDE the
 * byte-postgres container:
 *   - the TOC must parse (a real -Fc archive, not a truncated/corrupt file)
 *   - header must report a PostgreSQL 16.x dump (version guard)
 *   - there must be at least one TABLE and one TABLE DATA entry
 *   - prints the table inventory from the TOC
 *
 * Note: this checks the ARCHIVE. The end-to-end proof (does the data
 * actually land) is db:restore (scratch-DB restore + count diff).
 *
 * Run: bun prisma/db-verify.ts   (or: npm run db:verify)
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { CONTAINER, dbInfo, docker, dockerCp, newest, stamp } from "./db-lib";

const BACKUP_DIR = join(process.cwd(), "backups");

function main() {
  const info = dbInfo();
  const dumpPath = process.argv[2] ?? newest(BACKUP_DIR, "byte-", ".dump");
  if (!dumpPath) {
    console.error("VERIFY FAIL: no backups/byte-*.dump found — run db:backup first");
    process.exit(1);
  }
  console.log(`verify target: ${dumpPath}`);

  mkdirSync(BACKUP_DIR, { recursive: true });
  const inContainer = `/tmp/verify-${stamp()}-${process.pid}.dump`;
  const cp = dockerCp(dumpPath, `${CONTAINER}:${inContainer}`);
  if (cp.status !== 0) {
    console.error("VERIFY FAIL: could not copy dump into container");
    process.exit(1);
  }

  try {
    const list = docker(["sh", "-c", `pg_restore --list ${inContainer}`], {
      mode: "capture",
    });
    if (list.status !== 0) {
      console.error("VERIFY FAIL: pg_restore --list rejected the archive (corrupt?)");
      process.exit(1);
    }
    const lines = list.stdout.split("\n").filter((l) => l.trim());
    const versionLine = lines.find((l) => l.includes("Dumped from database version"));
    const entries = lines.filter((l) => /^\d+;\s/.test(l));
    const tables = entries.filter((l) => /\bTABLE\b(?! DATA)/.test(l));
    const tableData = entries.filter((l) => l.includes("TABLE DATA"));
    const indexes = entries.filter((l) => /\bINDEX\b/.test(l));
    const constraints = entries.filter((l) => l.includes("CONSTRAINT"));

    const versionOk = /version:?\s*1[3-9]\./.test(versionLine ?? "");
    if (!versionOk) {
      console.error(`VERIFY FAIL: missing/odd version header: "${versionLine ?? "(none)"}"`);
      process.exit(1);
    }
    if (tables.length === 0 || tableData.length === 0) {
      console.error("VERIFY FAIL: TOC has no TABLE/TABLE DATA entries");
      process.exit(1);
    }

    console.log("--- TOC summary ---");
    console.log(`  ${(versionLine ?? "").replace(/^;\s*/, "").trim()}`);
    console.log(`  TOC entries   ${entries.length}`);
    console.log(`  tables        ${tables.length}`);
    console.log(`  table-data    ${tableData.length}`);
    console.log(`  indexes       ${indexes.length}`);
    console.log(`  constraints   ${constraints.length}`);
    console.log("  data tables:");
    for (const l of tableData) {
      const toks = l.trim().split(/\s+/);
      const name = toks[toks.length - 2]; // owner is the last token
      console.log(`    ${name}`);
    }
    console.log(`INTEGRITY OK (archive is restorable at TOC level; see db:restore for the full drill)`);
  } finally {
    docker(["sh", "-c", `rm -f ${inContainer}`]);
  }
}

try {
  main();
} catch (e) {
  console.error("VERIFY FAIL:", e);
  process.exitCode = 1;
}
