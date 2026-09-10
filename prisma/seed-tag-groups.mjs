/**
 * BYTE — PHASE T1: tag-group seed. Idempotent upserts by slug (same pattern
 * as seed-taxonomy.mjs), bilingual names, `group` set on BOTH create and
 * update so re-running repairs drifted rows. Existing tags with the same
 * slug (e.g. "egg" if it ever existed ungrouped) just gain their group.
 *
 * Run: node prisma/seed-tag-groups.mjs
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: ["error"] });

const GROUPS = {
  "main-ingredient": [
    ["chicken", "مرغ", "Chicken"],
    ["beef", "گوشت گاو", "Beef"],
    ["lamb", "گوشت بره", "Lamb"],
    ["fish", "ماهی", "Fish"],
    ["seafood", "میگو و دریایی", "Seafood"],
    ["tomato", "گوجه", "Tomato"],
    ["mushroom", "قارچ", "Mushroom"],
    ["spinach", "اسفناج", "Spinach"],
    ["egg", "تخم‌مرغ", "Egg"],
    ["cheese", "پنیر", "Cheese"],
    ["chocolate", "شکلات", "Chocolate"],
    ["nuts", "آجیل", "Nuts"],
  ],
  season: [
    ["spring", "بهار", "Spring"],
    ["summer", "تابستان", "Summer"],
    ["autumn", "پاییز", "Autumn"],
    ["winter", "زمستان", "Winter"],
  ],
  "meal-time": [
    ["breakfast", "صبحانه", "Breakfast"],
    ["lunch", "ناهار", "Lunch"],
    ["dinner", "شام", "Dinner"],
    ["snack", "میان‌وعده", "Snack"],
  ],
  cost: [
    ["budget", "اقتصادی", "Budget"],
    ["mid", "متوسط", "Mid"],
    ["premium", "لاکچری", "Premium"],
  ],
  "article-type": [
    ["guide", "راهنما", "Guide"],
    ["history", "تاریخ", "History"],
    ["food-science", "علم غذا", "Food-Science"],
    ["interview", "گفت‌وگو", "Interview"],
    ["review", "بررسی", "Review"],
  ],
  hydration: [
    ["hyd-under-60", "آبدهی زیر ۶۰٪", "Under 60%"],
    ["hyd-60-64", "آبدهی ۶۰–۶۴٪", "60–64%"],
    ["hyd-65-69", "آبدهی ۶۵–۶۹٪", "65–69%"],
    ["hyd-70-plus", "آبدهی ۷۰٪+", "70%+"],
  ],
};

async function main() {
  let added = 0;
  for (const [group, list] of Object.entries(GROUPS)) {
    for (const [slug, nameFa, nameEn] of list) {
      const row = await db.tag.upsert({
        where: { slug },
        create: { slug, nameFa, nameEn, group },
        update: { nameFa, nameEn, group }, // repair drift on re-run
      });
      added++;
      console.log(`tag ${row.slug.padEnd(15)} [${group}] ${row.nameEn}`);
    }
  }
  const counts = {};
  for (const group of Object.keys(GROUPS)) {
    counts[group] = await db.tag.count({ where: { group } });
  }
  console.log("--- TAG-GROUP SEED SUMMARY ---");
  for (const [group, n] of Object.entries(counts)) {
    console.log(`${group.padEnd(16)} ${n}`);
  }
  console.log(`upserts          ${added}`);
}

main()
  .catch((e) => {
    console.error("seed-tag-groups FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
