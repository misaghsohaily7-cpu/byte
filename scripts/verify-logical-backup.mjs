import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const backupDir = path.join(process.cwd(), "backups", "pg");
const requested = process.argv[2];
const jsonPath = requested
  ? path.resolve(requested)
  : path.join(backupDir, readdirSync(backupDir).filter((name) => /^byte-pg-.+\.json$/.test(name)).sort().reverse()[0] ?? "");
if (!jsonPath || !existsSync(jsonPath) || !jsonPath.startsWith(backupDir + path.sep)) {
  throw new Error("No logical backup JSON found under backups/pg; run pnpm db:backup first.");
}
const sqlPath = jsonPath.replace(/\.json$/i, ".sql");
if (!existsSync(sqlPath)) throw new Error("Matching SQL data artifact is missing; the backup pair is incomplete.");
const snapshot = JSON.parse(readFileSync(jsonPath, "utf8"));
if (!snapshot.meta?.artifact?.includes("PostgreSQL logical backup") || !snapshot.rows || typeof snapshot.rows !== "object") {
  throw new Error("Backup JSON metadata or table rows are missing.");
}
const expected = Object.fromEntries(Object.entries(snapshot.rows).map(([table, rows]) => {
  if (!Array.isArray(rows)) throw new Error(`Backup table ${table} is not an array.`);
  return [table, rows.length];
}));
for (const [table, count] of Object.entries(expected)) {
  if (snapshot.meta.tables?.[table] !== count) throw new Error(`Backup metadata row count differs for table ${table}.`);
}
const sql = readFileSync(sqlPath, "utf8");
const inserts = sql.split(/\r?\n/).filter((line) => line.startsWith("INSERT INTO "));
const expectedTotal = Object.values(expected).reduce((sum, value) => sum + value, 0);
if (inserts.length !== expectedTotal) throw new Error(`SQL contains ${inserts.length} inserts but JSON contains ${expectedTotal} rows.`);
for (const table of Object.keys(expected)) {
  if (!sql.includes(`INSERT INTO "public"."${table}"`) && expected[table] > 0) {
    throw new Error(`SQL artifact is missing inserts for table ${table}.`);
  }
}
console.log(`Logical backup pair verified locally: ${Object.keys(expected).length} tables, ${expectedTotal} rows.`);
console.log("This checks local artifact consistency only; pnpm db:restore performs a PostgreSQL data replay in the isolated Neon test database.");
