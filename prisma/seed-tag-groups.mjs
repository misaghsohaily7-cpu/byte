/**
 * BYTE — canonical, idempotent tag registry seed.
 * The bilingual names and groups are shared with the protected admin sync
 * endpoint in src/data/tag-groups.json. This only adds/repairs Tag rows; it
 * never deletes tags or changes recipe/article/product associations.
 *
 * Run: node prisma/seed-tag-groups.mjs
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";
import { resolveDatabaseUrl } from "./seed-env.mjs";

assertDatabaseWriteTarget();

const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
const url = resolveDatabaseUrl(process.env.DATABASE_URL, env);
if (!url) {
  console.error("FATAL: no DATABASE_URL in .env");
  process.exit(1);
}

const groups = JSON.parse(readFileSync(new URL("../src/data/tag-groups.json", import.meta.url), "utf8"));
const db = new PrismaClient({ datasources: { db: { url } }, log: ["error"] });

async function main() {
  let upserts = 0;
  for (const [group, tags] of Object.entries(groups)) {
    for (const [slug, nameFa, nameEn] of tags) {
      const row = await db.tag.upsert({
        where: { slug },
        create: { slug, nameFa, nameEn, group },
        update: { nameFa, nameEn, group },
      });
      upserts++;
      console.log(`tag ${row.slug.padEnd(20)} [${group}] ${row.nameEn}`);
    }
  }

  const counts = await db.tag.groupBy({ by: ["group"], _count: { _all: true }, orderBy: { group: "asc" } });
  console.log("--- TAG GROUP SUMMARY ---");
  for (const row of counts) console.log(`${String(row.group ?? "unassigned").padEnd(20)} ${row._count._all}`);
  console.log(`upserts              ${upserts}`);
}

main()
  .catch((error) => {
    console.error("seed-tag-groups FAILED:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
