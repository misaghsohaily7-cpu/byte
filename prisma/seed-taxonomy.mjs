/**
 * BYTE - PHASE 1.1: taxonomy seed (new verticals, hierarchical categories,
 * grouped tags). Companion to seed-registry-p1.mjs / seed-plans.ts / the
 * retired seed-content.ts (JSON-era) - same idempotent-upsert-by-natural-key
 * pattern, same bilingual naming.
 *
 * Run: node prisma/seed-taxonomy.mjs        (or: bun prisma/seed-taxonomy.mjs)
 *
 * Conventions mirrored from existing seeds:
 * - Vertical uses a natural string id (like bakery/pastry/coffee/drinks);
 *   Tag = unique slug; Category = cuid id + unique slug + self-relation.
 * - Category is two passes: parents first, then children connected to their
 *   parent by slug (parentId set on both create and update, so re-running
 *   repairs broken links too).
 * - Every upsert touches create + update, so re-running is always safe.
 * - Colors are stored as the `color` token on Vertical (open field) and
 *   resolved by src/lib/vertical-colors.ts. Canonical verticals use the
 *   BYTE palette; this seed does not write raw hex values.
 */

import { PrismaClient } from "@prisma/client";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";

assertDatabaseWriteTarget();

const db = new PrismaClient({ log: ["error"] });

/* ------------------------- verticals ------------------------- */

const VERTICALS = [
  {
    id: "bakery",
    nameFa: "نان",
    nameEn: "BAKERY",
    color: "mustard",
    taglineFa: "نان، خمیر و هر چه درون فر می‌رود",
    taglineEn: "Bread, dough and everything the oven touches",
  },
  {
    id: "coffee",
    nameFa: "قهوه",
    nameEn: "COFFEE",
    color: "crust",
    taglineFa: "دانه، اسپرسو و روش‌های دم‌آوری",
    taglineEn: "Beans, espresso and brew methods",
  },
  {
    id: "cooking",
    nameFa: "آشپزی",
    nameEn: "COOKING",
    color: "cooking", // Phase 1.2 token → terracotta #C65D3E (vertical-colors.ts)
    taglineFa: "غذاهای روزمره، از دیگ تا دیس",
    taglineEn: "Everyday cooking, from pot to plate",
  },
  {
    id: "drinks",
    nameFa: "نوشیدنی",
    nameEn: "Drinks",
    color: "blue",
    taglineFa: "از چای گرم تا اسموتی سرد",
    taglineEn: "Hot and cold drinks — blended, brewed, frozen",
    subtitleFa: "بار نوشیدنی سرد و گرم",
    subtitleEn: "The cold & warm drinks bar",
  },
  {
    // R2b-HF SCOPE RULE: vertical=health is SPECIALIZED clinical content
    // only (therapeutic diets, allergen protocols, meal-plan medicine).
    // "Vegetarian/gluten-free/low-sodium" is a CROSS-CUTTING FACET — the
    // `dietary` tag group rides on recipes in their TRUE vertical
    // (gluten-free pizza stays in bakery + dietary:gluten-free).
    // Canonical wording is pinned against this literal by
    // src/lib/admin/health-scope.test.ts (drift guard).
    id: "health",
    nameFa: "سلامتی",
    nameEn: "HEALTH",
    color: "health", // Phase 1.2 token → fresh green #8BC34A (vertical-colors.ts)
    taglineFa: "تغذیه بالینی و رژیم‌درمانی",
    taglineEn: "Clinical nutrition & therapeutic dietetics",
    subtitleFa: "تغذیه بالینی و رژیم‌درمانی",
    subtitleEn: "Clinical nutrition & therapeutic dietetics",
  },
  {
    id: "pastry",
    nameFa: "شیرینی",
    nameEn: "PASTRY",
    color: "brand",
    taglineFa: "شیرینی‌پزی دقیق و هندسی",
    taglineEn: "Precise, geometric pastry",
  },
];

/* ------------------------ categories ------------------------ */
/* Parent = vertical home category; children = taxonomy leaves.  */
/* `priority` orders siblings (low = first).                     */

const CATEGORIES = {
  cooking: [
    {
      slug: "cooking",
      nameFa: "آشپزی",
      nameEn: "Cooking",
      children: [
        ["mains", "غذاهای اصلی", "Mains"],
        ["soups", "سوپ‌ها", "Soups"],
        ["salads", "سالادها", "Salads"],
        ["sauces", "سس‌ها", "Sauces"],
        ["breakfast", "صبحانه", "Breakfast"],
        ["appetizers", "پیش‌غذا", "Appetizers"],
        ["one-pot", "یک‌قابلمه‌ای", "One-Pot"],
        ["italian", "ایتالیایی", "Italian"],
        ["japanese", "ژاپنی", "Japanese"],
        ["mexican", "مکزیکی", "Mexican"],
        ["middle-eastern", "خاورمیانه‌ای", "Middle Eastern"],
        ["indian", "هندی", "Indian"],
      ],
    },
  ],
  health: [
    {
      slug: "health",
      nameFa: "سلامتی",
      nameEn: "Health",
      children: [
        ["superfoods", "ابَرغذاها", "Superfoods"],
        ["supplements", "مکمل‌ها", "Supplements"],
        ["keto", "کتوژنیک", "Keto"],
        ["vegan", "گیاهی", "Vegan"],
        ["gluten-free", "بدون گلوتن", "Gluten-Free"],
      ],
    },
  ],
  bakery: [
    {
      slug: "bakery",
      nameFa: "نان",
      nameEn: "Bakery",
      children: [
        ["sourdough", "خمیرترش", "Sourdough"],
        ["yeasted", "نان‌های مخمری", "Yeasted"],
        ["flatbreads", "نان‌های تخت", "Flatbreads"],
        ["pastries", "شیرینی‌های خانگی", "Pastries"],
        ["pizza", "پیتزا", "Pizza"],
        ["cakes", "کیک", "Cakes"],
        ["cookies", "کلوچه", "Cookies"],
      ],
    },
  ],
  // R1 PART 2 — drinks vertical tree (renamed vertical; migration
  // drinks_vertical mirrors this for existing databases)
  drinks: [
    {
      slug: "drinks",
      nameFa: "نوشیدنی",
      nameEn: "Drinks",
      children: [
        ["warm-drinks", "نوشیدنی گرم", "Warm Drinks"],
        ["cold-drinks", "نوشیدنی سرد", "Cold Drinks"],
      ],
    },
  ],
};

/* --------------------------- tags --------------------------- */
/* Stable slugs with a real semantic group; the canonical content-tag
   registry and expanded facets are kept in seed-tag-groups.mjs. */

const TAGS = {
  dietary: [
    ["gluten-free", "بدون گلوتن", "Gluten-Free"],
    ["vegan", "وگان", "Vegan"],
    ["vegetarian", "گیاه‌خوار", "Vegetarian"],
    ["keto", "کتوژنیک", "Keto"],
    ["dairy-free", "بدون لبنیات", "Dairy-Free"],
    ["sugar-free", "بدون شکر", "Sugar-Free"],
    ["high-protein", "پرپروتئین", "High-Protein"],
  ],
  technique: [
    ["fermented", "تخمیرشده", "Fermented"],
    ["sous-vide", "سووید", "Sous-vide"],
    ["no-knead", "بدون ورز", "No-knead"],
    ["laminated", "لایه‌ای", "Laminated"],
    ["cold-ferment", "تخمیر سرد", "Cold ferment"],
  ],
  time: [
    ["under-30", "کمتر از ۳۰ دقیقه", "Under 30 min"],
    ["under-60", "کمتر از ۶۰ دقیقه", "Under 60 min"],
    ["meal-prep", "آماده‌سازی وعده", "Meal prep"],
    ["make-ahead", "آماده‌سازی از قبل", "Make ahead"],
    ["one-bowl", "یک‌کاسه‌ای", "One bowl"],
  ],
};

/* ---------------------------- main ---------------------------- */

async function main() {
  /* --- verticals (idempotent upsert by id) --- */
  for (const v of VERTICALS) {
    const row = await db.vertical.upsert({
      where: { id: v.id },
      create: v,
      update: {
        nameFa: v.nameFa,
        nameEn: v.nameEn,
        color: v.color,
        taglineFa: v.taglineFa,
        taglineEn: v.taglineEn,
        // R2b-HF — hero subtitle (undefined = untouched, so verticals
        // without curated copy keep whatever the admin stored)
        subtitleFa: v.subtitleFa,
        subtitleEn: v.subtitleEn,
      },
    });
    console.log(
      `vertical  ${row.id.padEnd(9)} ${row.nameEn.padEnd(10)} color=${row.color}`,
    );
  }

  /* --- categories: pass 1 — parents (vertical home) --- */
  const parentBySlug = new Map();
  let prio = 0;
  for (const groups of Object.values(CATEGORIES)) {
    for (const g of groups) {
      const row = await db.category.upsert({
        where: { slug: g.slug },
        create: {
          slug: g.slug,
          nameFa: g.nameFa,
          nameEn: g.nameEn,
          priority: prio++,
          metaTitleEn: `${g.nameEn} — BYTE`,
          metaTitleFa: `${g.nameFa} — بایت`,
        },
        update: {
          nameFa: g.nameFa,
          nameEn: g.nameEn,
        },
      });
      parentBySlug.set(g.slug, row.id);
      console.log(`category  ${row.slug.padEnd(16)} (parent)`);
    }
  }

  /* --- categories: pass 2 — children (connect parent by slug map) --- */
  for (const groups of Object.values(CATEGORIES)) {
    for (const g of groups) {
      const parentId = parentBySlug.get(g.slug);
      let cprio = 0;
      for (const [slug, nameFa, nameEn] of g.children) {
        const row = await db.category.upsert({
          where: { slug },
          create: {
            slug,
            nameFa,
            nameEn,
            parentId,
            priority: cprio++,
            metaTitleEn: `${nameEn} — BYTE`,
            metaTitleFa: `${nameFa} — بایت`,
          },
          update: {
            nameFa,
            nameEn,
            parentId,
          },
        });
        console.log(`category    ${row.slug.padEnd(16)} → parent=${g.slug}`);
      }
    }
  }

  /* --- tags (idempotent upsert by slug) --- */
  for (const [group, list] of Object.entries(TAGS)) {
    for (const [slug, nameFa, nameEn] of list) {
      const row = await db.tag.upsert({
        where: { slug },
        create: { slug, nameFa, nameEn, group },
        update: { nameFa, nameEn, group },
      });
      console.log(`tag       ${row.slug.padEnd(13)} [${group}] ${row.nameEn}`);
    }
  }

  /* --- summary --- */
  const [verticals, categories, parents, children, tags] = await Promise.all([
    db.vertical.count(),
    db.category.count(),
    db.category.count({ where: { parentId: null } }),
    db.category.count({ where: { NOT: { parentId: null } } }),
    db.tag.count(),
  ]);
  console.log("--- TAXONOMY SEED SUMMARY ---");
  console.log(`verticals        ${verticals} total (${VERTICALS.length} canonical records upserted)`);
  console.log(
    `categories       ${categories} total → ${parents} parents / ${children} children`,
  );
  console.log(
    `tags             ${tags} total (${Object.values(TAGS).flat().length} added)`,
  );
}

main()
  .catch((e) => {
    console.error("seed-taxonomy FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
