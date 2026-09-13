/**
 * BK1 — DOCKER-NATIVE BACKUP (db:backup).
 *
 * Two artifacts per run, both under backups/ (gitignored):
 *   1. backups/byte-YYYYMMDD-HHMM.dump          — pg_dump -Fc (custom format)
 *      produced INSIDE the byte-postgres container, moved out via `docker cp`
 *      (byte-exact; never streams binary through docker stdout).
 *   2. backups/content-YYYYMMDD-HHMM.json       — content snapshot:
 *      verticals, categories, tags, recipes+variations+items, articles,
 *      products, users by COUNT ONLY (no password hashes in backups).
 *      Read-only Prisma queries (inventory spirit of content-inventory.ts).
 *
 * Rotation: keep the newest 10 of each artifact type.
 * NEVER writes to the database.
 *
 * Run: bun prisma/db-backup.ts   (or: npm run db:backup)
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { CONTAINER, dbInfo, docker, dockerCp, fileSize, stamp } from "./db-lib";

const BACKUP_DIR = join(process.cwd(), "backups");
const KEEP = 10;

const info = dbInfo();
const db = new PrismaClient({
  datasources: { db: { url: info.url } },
  log: ["error"],
});

function rotate(prefix: string, ext: string): number {
  let pruned = 0;
  const files = readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith(prefix) && f.endsWith(ext))
    .sort()
    .reverse();
  for (const f of files.slice(KEEP)) {
    rmSync(join(BACKUP_DIR, f));
    pruned++;
  }
  return pruned;
}

async function dumpArtifact(dumpPath: string): Promise<void> {
  const inContainer = `/tmp/${dumpPath.split(/[\\/]/).pop()}`;
  // 1 — pg_dump writes the custom-format file INSIDE the container
  const r = docker(
    ["pg_dump", "-U", info.user, "-d", info.db, "-Fc", "-f", inContainer],
    { env: { PGPASSWORD: info.password } },
  );
  if (r.status !== 0) throw new Error("pg_dump failed inside container");
  // 2 — move it out byte-exact, then remove the in-container copy
  const c = dockerCp(`${CONTAINER}:${inContainer}`, dumpPath);
  docker(["sh", "-c", `rm -f ${inContainer}`]);
  if (c.status !== 0) throw new Error("docker cp of dump failed");
  const size = fileSize(dumpPath);
  if (size <= 0) throw new Error(`dump file missing or empty: ${dumpPath}`);
}

async function contentArtifact(jsonPath: string): Promise<Record<string, number>> {
  const [verticals, categories, tags, usersCount, recipes, articles, products] = await Promise.all([
    db.vertical.findMany({ orderBy: { id: "asc" } }),
    db.category.findMany({
      select: { id: true, slug: true, nameFa: true, nameEn: true, parentId: true },
      orderBy: { slug: "asc" },
    }),
    db.tag.findMany({
      select: { id: true, slug: true, nameFa: true, nameEn: true, group: true },
      orderBy: { slug: "asc" },
    }),
    db.user.count(), // COUNT ONLY — user rows are deliberately NOT exported
    db.recipe.findMany({
      orderBy: { createdAt: "asc" },
      include: { variations: { orderBy: { createdAt: "asc" }, include: { items: { orderBy: { order: "asc" } } } } },
    }),
    db.article.findMany({ orderBy: { createdAt: "asc" } }),
    db.product.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  const snapshot = {
    meta: {
      generatedAt: new Date().toISOString(),
      sourceDatabase: info.db,
      tool: "prisma/db-backup.ts (BK1)",
      usersCount,
    },
    verticals,
    categories,
    tags,
    recipes,
    articles,
    products,
  };
  writeFileSync(jsonPath, JSON.stringify(snapshot, null, 1), "utf8");
  return {
    verticals: verticals.length,
    categories: categories.length,
    tags: tags.length,
    recipes: recipes.length,
    variations: recipes.reduce((n, r) => n + r.variations.length, 0),
    items: recipes.reduce((n, r) => n + r.variations.reduce((k, v) => k + v.items.length, 0), 0),
    articles: articles.length,
    products: products.length,
  };
}

async function main() {
  const started = Date.now();
  mkdirSync(BACKUP_DIR, { recursive: true });
  let ts = stamp();
  // same-minute re-run guard — never overwrite an existing backup pair
  while (existsSync(join(BACKUP_DIR, `byte-${ts}.dump`))) {
    if (Date.now() - started > 70_000) throw new Error("backup stamp still colliding after 70s");
    await new Promise((r) => setTimeout(r, 3000));
    ts = stamp();
  }
  const dumpPath = join(BACKUP_DIR, `byte-${ts}.dump`);
  const jsonPath = join(BACKUP_DIR, `content-${ts}.json`);

  await dumpArtifact(dumpPath);
  const counts = await contentArtifact(jsonPath);
  const rot = rotate("byte-", ".dump") + rotate("content-", ".json");

  console.log("BACKUP OK");
  console.log(`  dump     ${dumpPath}  (${Math.round(statSync(dumpPath).size / 1024)} KB)`);
  console.log(`  content  ${jsonPath}  (${Math.round(statSync(jsonPath).size / 1024)} KB)`);
  console.log(
    `  rows     ` + Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(" "),
  );
  console.log(`  users    exported count-only (see meta.usersCount in the JSON)`);
  console.log(`  rotation keep ${KEEP}${rot ? ` (pruned ${rot})` : ""} · ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main()
  .catch((e) => {
    console.error("BACKUP FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
