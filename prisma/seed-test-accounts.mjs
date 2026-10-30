/**
 * BYTE — P2 role panels: TEST ACCOUNTS seed.
 *
 * Creates the full role surface for manual verification:
 *   partner1 (approved + 2 products: 1 approved/1 pending + 1 pending recipe)
 *   partner2 (application pending)
 *   partner3 (suspended + 1 approved product → HIDDEN publicly by the
 *            partner-status gate, though the product itself is approved)
 *   editor1/editor2 (panel role + each: 1 published article (author) +
 *                    1 published COOKING recipe, standard measure, 3 rows)
 *   admin1 (synthetic administrator, isolated test DB only)
 *   user1 (premium BYTE CLUB + 3 favorites + 1 approved comment)
 *   user2 (premium) · user3 (2 favorites) · user4/user5 (plain)
 *
 * All accounts use a random password from the ignored local test env file;
 * it is never printed or reused in production. Idempotent: upserts by natural keys (email / slug /
 * userId+slug triples); re-running repairs drift instead of duplicating,
 * and NEVER touches accounts it didn't create (emails are namespaced to
 * @test.byte). The premium plan row is created only if absent (the seed
 * doesn't fight owner-edited plans).
 *
 * Run through the isolated DB wrapper: pnpm db:seed-test-accounts
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { assertTestDatabaseReady } from "./test-db-safety.mjs";

const { env: testEnv, databaseUrl } = assertTestDatabaseReady();

// Generated in .env.test.local for this isolated database; never log it.
const PASSWORD = testEnv.BYTE_TEST_ACCOUNT_PASSWORD;
if (!PASSWORD || PASSWORD.length < 24) throw new Error("BYTE_TEST_ACCOUNT_PASSWORD is required for test fixtures.");
const hash = bcrypt.hashSync(PASSWORD, 10);
const db = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } }, log: ["error"] });

/* ------------------------------------------------------------------ */
/* account table (printed at the end)                                  */
/* ------------------------------------------------------------------ */
const USERS = [
  { email: "partner1@test.byte", name: "Partner One", role: "user" },
  { email: "partner2@test.byte", name: "Partner Two", role: "user" },
  { email: "partner3@test.byte", name: "Partner Three", role: "user" },
  { email: "editor1@test.byte", name: "Editor One", role: "editor", creatorEnabled: true, slug: "editor-one" },
  { email: "editor2@test.byte", name: "Editor Two", role: "editor", slug: "editor-two" },
  { email: "admin1@test.byte", name: "Admin Test", role: "admin" },
  {
    email: "influencer1@test.byte",
    name: "Chef Test",
    role: "user",
    creatorEnabled: true,
    instagramHandle: "chef_test",
    instagramFollowers: 50000,
    bioFa: "سرآشپز و تولیدکننده محتوای غذایی",
    bioEn: "Chef and food content creator",
    specialty: "cooking",
    isVerified: true,
  },
  { email: "user1@test.byte", name: "User One", role: "user", premium: true },
  { email: "user2@test.byte", name: "User Two", role: "user", premium: true },
  { email: "user3@test.byte", name: "User Three", role: "user" },
  { email: "user4@test.byte", name: "User Four", role: "user" },
  { email: "user5@test.byte", name: "User Five", role: "user" },
];

const IMAGE = "/logo.svg";

async function ensureUser(spec) {
  /* I1 — optional profile fields ride through only when the spec declares
     them (slug is the C1 writer persona; the rest are influencer fields). */
  const optional = {};
  for (const key of [
    "slug",
    "creatorEnabled",
    "instagramHandle",
    "instagramFollowers",
    "bioFa",
    "bioEn",
    "avatar",
    "specialty",
    "isVerified",
  ]) {
    if (spec[key] !== undefined) optional[key] = spec[key];
  }
  const row = await db.user.upsert({
    where: { email: spec.email },
    create: {
      email: spec.email,
      name: spec.name,
      role: spec.role,
      passwordHash: hash,
      isActive: true,
      emailVerifiedAt: new Date(),
      ...optional,
    },
    update: {
      name: spec.name,
      role: spec.role,
      passwordHash: hash,
      isActive: true,
      emailVerifiedAt: new Date(),
      ...optional,
    },
    select: { id: true, email: true, role: true },
  });
  return row;
}

async function ensurePartner(userId, data) {
  return db.partner.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: { id: true, slug: true, status: true },
  });
}

async function ensureProduct(slug, data) {
  return db.product.upsert({
    where: { slug },
    create: {
      slug,
      nameFa: data.nameFa,
      nameEn: data.nameEn,
      blurbFa: data.blurbFa ?? "توضیح فارسی محصول آزمایشی",
      blurbEn: data.blurbEn ?? "Test product blurb",
      priceFa: data.priceFa ?? "۱۲۰٬۰۰۰ تومان",
      priceEn: data.priceEn ?? "120,000 IRR",
      verticalId: data.verticalId ?? "bakery",
      published: data.published ?? true,
      approvalStatus: data.approvalStatus ?? "approved",
      inStock: data.inStock ?? true,
      sku: data.sku ?? `TST-${slug.toUpperCase()}`,
      image: data.image ?? IMAGE,
      partnerId: data.partnerId ?? null,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    update: {
      nameFa: data.nameFa,
      nameEn: data.nameEn,
      published: data.published ?? true,
      approvalStatus: data.approvalStatus ?? "approved",
      partnerId: data.partnerId ?? null,
    },
    select: { id: true, slug: true, approvalStatus: true },
  });
}

const VARIATION_DEFAULTS = {
  slug: "classic",
  nameFa: "کلاسیک",
  nameEn: "Classic",
  source: "test-seed",
  targetPieces: 1,
  targetWeightPerPieceG: 500,
  fermentType: "direct",
  fermentHours: 1,
  fermentTempC: 24,
  steps: [{ text_fa: "مراحل آزمایشی.", text_en: "Test step." }],
  measureMode: "standard",
};

async function ensureRecipe(slug, data, withVariation) {
  const recipe = await db.recipe.upsert({
    where: { slug },
    create: {
      slug,
      verticalId: data.verticalId,
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      descriptionFa: data.descriptionFa ?? "توضیح فارسی دستور آزمایشی",
      descriptionEn: data.descriptionEn ?? "Test recipe description",
      storyFa: data.storyFa ?? ["رند شده برای تست نقش‌ها"],
      storyEn: data.storyEn ?? ["Rendered for the role test"],
      image: data.image ?? IMAGE,
      difficulty: data.difficulty ?? "easy",
      prepMin: data.prepMin ?? 15,
      cookMin: data.cookMin ?? 30,
      published: data.published ?? true,
      approvalStatus: data.approvalStatus ?? "approved",
      showFormulaCalculator: data.showFormulaCalculator ?? true,
      authorId: data.authorId ?? null,
      partnerId: data.partnerId ?? null,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    update: {
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      published: data.published ?? true,
      approvalStatus: data.approvalStatus ?? "approved",
      authorId: data.authorId ?? null,
      partnerId: data.partnerId ?? null,
      ...(data.showFormulaCalculator === undefined ? {} : { showFormulaCalculator: data.showFormulaCalculator }),
      ...(Array.isArray(data.tags) ? { tagSlugs: data.tags } : {}),
    },
    select: { id: true, slug: true },
  });
  /* R1 — exact tag list repair (m2m + ordered tagSlugs JSON in lockstep).
     Only when the caller declares tags; unknown slugs are reported. */
  if (Array.isArray(data.tags)) {
    const tagRows = await db.tag.findMany({
      where: { slug: { in: data.tags } },
      select: { id: true, slug: true },
    });
    const missing = data.tags.filter((s) => !tagRows.some((t) => t.slug === s));
    if (missing.length) console.log(`  ! recipe ${slug}: unknown tags skipped: ${missing.join(", ")}`);
    await db.recipe.update({
      where: { id: recipe.id },
      data: {
        tagSlugs: tagRows.map((t) => t.slug),
        tags: { set: tagRows.map((t) => ({ id: t.id })) },
      },
    });
  }
  if (withVariation) {
    const variation = await db.recipeVariation.upsert({
      where: { recipeId_slug: { recipeId: recipe.id, slug: VARIATION_DEFAULTS.slug } },
      create: { recipeId: recipe.id, ...VARIATION_DEFAULTS },
      update: {},
      select: { id: true },
    });
    // 3 formula rows — idempotent through the variation+ingredient unique
    const rows = [
      { ingredientId: "flour-sangak", bakersPct: 300, isFlour: true, isWater: false },
      { ingredientId: "water-drinking", bakersPct: 180, isFlour: false, isWater: true },
      { ingredientId: "salt-table", bakersPct: 6, isFlour: false, isWater: false },
    ];
    for (const [i, r] of rows.entries()) {
      await db.formulaItem.upsert({
        where: { variationId_ingredientId: { variationId: variation.id, ingredientId: r.ingredientId } },
        create: { variationId: variation.id, ingredientId: r.ingredientId, bakersPct: r.bakersPct, unit: "g", isFlour: r.isFlour, isWater: r.isWater, order: i },
        update: { bakersPct: r.bakersPct, order: i },
      });
    }
  }
  return recipe;
}

async function ensureArticle(slug, data) {
  return db.article.upsert({
    where: { slug },
    create: {
      slug,
      verticalId: data.verticalId,
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      excerptFa: data.excerptFa ?? "چکیده فارسی نوشته آزمایشی",
      excerptEn: data.excerptEn ?? "Test article excerpt",
      bodyFa: ["نوشته آزمایشی برای تست نقش‌ها — بند فارسی."],
      bodyEn: ["Test article rendered for the role panels — English para."],
      cover: IMAGE,
      publishDate: new Date(),
      published: data.published ?? true,
      authorId: data.authorId ?? null,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    update: {
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      published: data.published ?? true,
      authorId: data.authorId ?? null,
    },
    select: { id: true, slug: true },
  });
}

async function ensureFavorite(userId, contentType, contentId) {
  await db.favorite.upsert({
    where: { userId_contentType_contentId: { userId, contentType, contentId } },
    create: { userId, contentType, contentId },
    update: {},
  });
}

async function ensurePremium(userId) {
  let plan = await db.membershipPlan.findFirst({ orderBy: { priceAmount: "asc" } });
  if (!plan) {
    plan = await db.membershipPlan.create({
      data: {
        slug: "test-monthly",
        nameFa: "بایت کلاب — ماهانه",
        nameEn: "BYTE CLUB — Monthly",
        priceAmount: 290000,
        currency: "IRR",
        interval: "monthly",
        featuresFa: ["تست"],
        featuresEn: ["test"],
      },
    });
  }
  const existing = await db.subscription.findFirst({ where: { userId, status: "active" } });
  if (!existing) {
    await db.subscription.create({
      data: { userId, planId: plan.id, status: "active", source: "manual", expiresAt: null },
    });
  }
}

/* ------------------------------------------------------------------ */

async function main() {
  /* users */
  const by = {};
  for (const spec of USERS) by[spec.email.split("@")[0]] = await ensureUser(spec);

  /* partners */
  const p1 = await ensurePartner(by.partner1.id, {
    businessName: "Partner One Co.",
    slug: "test-partner-one",
    status: "approved",
    bioFa: "همکار آزمایشی تأییدشده",
    bioEn: "Approved test partner",
  });
  await ensurePartner(by.partner2.id, {
    businessName: "Partner Two Co.",
    slug: "test-partner-two",
    status: "pending",
  });
  const p3 = await ensurePartner(by.partner3.id, {
    businessName: "Partner Three Co.",
    slug: "test-partner-three",
    status: "suspended",
  });

  /* partner content */
  const p1ApprovedProduct = await ensureProduct("test-p1-approved-flour", {
    nameFa: "آرد تستی همکار یک",
    nameEn: "Partner One Test Flour",
    partnerId: p1.id,
    approvalStatus: "approved",
    /* D1 — test content must NOT appear on the public shop */
    published: false,
  });
  await ensureProduct("test-p1-pending-grinder", {
    nameFa: "آسیاب در انتظار تست همکار یک",
    nameEn: "Partner One Pending Grinder",
    partnerId: p1.id,
    approvalStatus: "pending",
  });
  await ensureRecipe(
    "test-p1-pending-recipe",
    { verticalId: "bakery", titleFa: "دستور در انتظار همکار یک", titleEn: "Partner One Pending Recipe", partnerId: p1.id, approvalStatus: "pending" },
    false,
  );
  // suspended partner — product APPROVED but publicly HIDDEN by the gate
  await ensureProduct("test-p3-hidden-yeast", {
    nameFa: "مخمر همکار معلق (پنهان)",
    nameEn: "Suspended Partner Yeast (Hidden)",
    partnerId: p3.id,
    approvalStatus: "approved",
  });

  /* editors — each: published article (author) + published cooking recipe
     (standard measure mode, 3 formula rows). R1 — cooking recipes carry an
     EXACT registry tag list: technique/diet only, NEVER fermented/hyd-*. */
  const COOKING_TAGS_KUKU = ["egg", "high-protein", "vegetarian", "under-30", "beginner"];
  const COOKING_TAGS_SOUP = ["vegetarian", "high-protein", "one-bowl", "under-60", "beginner"];
  const ed1Article = await ensureArticle("test-editor1-article", {
    verticalId: "cooking",
    titleFa: "نوشته سردبیر یک",
    titleEn: "Editor One Article",
    authorId: by.editor1.id,
    published: false,
  });
  const ed1Recipe = await ensureRecipe(
    "test-editor1-standard-kuku",
    { verticalId: "cooking", titleFa: "کوکوی آزمایشی سردبیر یک", titleEn: "Editor One Test Kuku", authorId: by.editor1.id, tags: COOKING_TAGS_KUKU, published: false, approvalStatus: "rejected", showFormulaCalculator: false },
    true,
  );
  const ed2Article = await ensureArticle("test-editor2-article", {
    verticalId: "cooking",
    titleFa: "نوشته سردبیر دو",
    titleEn: "Editor Two Article",
    authorId: by.editor2.id,
    published: false,
  });
  const ed2Recipe = await ensureRecipe(
    "test-editor2-standard-soup",
    { verticalId: "cooking", titleFa: "سوپ آزمایشی سردبیر دو", titleEn: "Editor Two Test Soup", authorId: by.editor2.id, tags: COOKING_TAGS_SOUP, published: false, approvalStatus: "rejected", showFormulaCalculator: false },
    true,
  );

  /* premium + membership */
  await ensurePremium(by.user1.id);
  await ensurePremium(by.user2.id);

  /* favorites — real, resolvable slugs so /me renders them */
  await ensureFavorite(by.user1.id, "recipe", ed1Recipe.slug);
  await ensureFavorite(by.user1.id, "article", ed1Article.slug);
  await ensureFavorite(by.user1.id, "product", p1ApprovedProduct.slug);
  await ensureFavorite(by.user3.id, "recipe", ed2Recipe.slug);
  await ensureFavorite(by.user3.id, "article", ed2Article.slug);

  /* user1 — one PUBLISHED ("approved") comment on editor1's article */
  const existingComment = await db.comment.findFirst({
    where: { authorId: by.user1.id, contentId: ed1Article.id, contentType: "article" },
  });
  if (!existingComment) {
    await db.comment.create({
      data: {
        authorId: by.user1.id,
        contentType: "article",
        contentId: ed1Article.id,
        text: "کامنت تأییدشده آزمایشی — thanks for the write-up!",
        status: "published",
      },
    });
  }

  /* ---------------- credentials table ---------------- */
  const rows = [
    ["partner1@test.byte", "user", "approved partner · 2 products (1 app/1 pend) · 1 pending recipe"],
    ["partner2@test.byte", "user", "partner application PENDING"],
    ["partner3@test.byte", "user", "SUSPENDED partner · 1 approved product (hidden publicly)"],
    ["editor1@test.byte", "editor + creator", "panel + creator studio — article + cooking recipe"],
    ["editor2@test.byte", "editor", "panel — article + cooking recipe (standard, 3 rows)"],
    ["admin1@test.byte", "admin", "synthetic admin fixture · isolated test DB only"],
    ["influencer1@test.byte", "user + creator", "@chef_test · 50k followers · cooking · verified"],
    ["user1@test.byte", "user", "PREMIUM · 3 favorites · 1 published comment"],
    ["user2@test.byte", "user", "PREMIUM"],
    ["user3@test.byte", "user", "2 favorites"],
    ["user4@test.byte", "user", "plain"],
    ["user5@test.byte", "user", "plain"],
  ];
  console.log("\nBYTE synthetic test account fixture summary (credentials are stored only in ignored .env.test.local)");
  console.log("email                 role     notes");
  console.log("-".repeat(96));
  for (const [email, role, notes] of rows) {
    console.log(`${email.padEnd(21)} ${role.padEnd(8)} ${notes}`);
  }
  console.log("-".repeat(96), "\n");
}

main()
  .catch((e) => {
    console.error("SEED FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
