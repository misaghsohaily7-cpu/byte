import { describe, expect, it } from "vitest";
import {
  IMAGE_MIN_PIXELS,
  RECIPE_IMAGE_SPECS,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildRecipeJsonLd,
  minToIso,
  recipeImageUrls,
  stripInstruction,
  type RecipeLdFamily,
  type RecipeLdVariation,
} from "./jsonld";

const BASE = "https://byte.food";

function family(over: Partial<RecipeLdFamily> = {}): RecipeLdFamily {
  return {
    slug: "napoletana-pizza",
    title_fa: "پیتزای ناپولیتان",
    title_en: "Neapolitan Pizza",
    description_fa: "خمیر ۷۲ ساعت سرد",
    description_en: "72h cold dough",
    image: "/img/recipes/napoletana.jpg",
    authorName: null,
    datePublished: "2026-05-01T09:00:00.000Z",
    dateModified: "2026-06-15T12:30:00.000Z",
    prep_min: 45,
    cook_min: 2,
    rest_min: 4320,
    servings: 4,
    verticalNameEn: "Cooking",
    tags: [
      { name_fa: "ایتالیایی", name_en: "italian", group: "heritage" },
      { name_fa: "گلوتن", name_en: "gluten", group: "allergen" },
      { name_fa: "شام", name_en: "dinner", group: "occasion" },
    ],
    nutrition: { calories: 2500, carbs_g: 300, protein_g: 90, fat_g: 60 },
    ...over,
  };
}

function variation(over: Partial<RecipeLdVariation> = {}): RecipeLdVariation {
  return {
    slug: "tradizionale",
    name_fa: "سنتی",
    name_en: "Tradizionale",
      measure_mode: "bakers",
    formula: {
      target: { pieces: 6, weight_per_piece_g: 250 },
      items: [
        { name_fa: "آرد فارینا ۰۰", name_en: "farina 00", bakers_pct: 100 },
        { name_fa: "آب", name_en: "water", bakers_pct: 60 },
        { name_fa: "نمک", name_en: "salt", bakers_pct: 2.8 },
      ],
    },
    steps: [
      { text_fa: "آب و نمک را حل کنید.", text_en: "Dissolve the salt in water.", locked: false },
      { text_fa: "مخمر را اضافه کنید.", text_en: "Add the yeast.", locked: false },
    ],
    ...over,
  };
}

describe("minToIso (G4 pinned durations)", () => {
  it("formats minutes, hours, and mixed spans", () => {
    expect(minToIso(45)).toBe("PT45M");
    expect(minToIso(150)).toBe("PT2H30M");
    expect(minToIso(60)).toBe("PT1H");
    expect(minToIso(90)).toBe("PT1H30M");
    expect(minToIso(0)).toBe("PT0M");
  });

  it("floors fractions and clamps negatives to PT0M", () => {
    expect(minToIso(45.9)).toBe("PT45M");
    expect(minToIso(-5)).toBe("PT0M");
    expect(minToIso(Number.NaN)).toBe("PT0M");
  });
});

describe("stripInstruction (EN + FA label hygiene)", () => {
  it("strips English labels with any digits and separators", () => {
    expect(stripInstruction("Step 3: shape the dough balls")).toBe("shape the dough balls");
    expect(stripInstruction("STEP 1 - Dissolve the salt")).toBe("Dissolve the salt");
    expect(stripInstruction("Stage 2. Fold every 40 minutes")).toBe("Fold every 40 minutes");
    expect(stripInstruction("PRO TIP — keep the bench cold")).toBe("keep the bench cold");
  });

  it("strips Persian labels incl. Persian digits and full-width colon", () => {
    expect(stripInstruction("گام ۳: خمیر را گوی کنید")).toBe("خمیر را گوی کنید");
    expect(stripInstruction("مرحله 1: آب و نمک را حل کنید")).toBe("آب و نمک را حل کنید");
    expect(stripInstruction("مرحله ۲： مخمر را اضافه کنید")).toBe("مخمر را اضافه کنید");
    expect(stripInstruction("۲- رومال را بجوشانید")).toBe("رومال را بجوشانید");
  });

  it("LEAVES legitimate sentences that merely start with the word", () => {
    expect(stripInstruction("گام به گام با دستِ آردشده کار کنید")).toBe("گام به گام با دستِ آردشده کار کنید");
    expect(stripInstruction("Step by step the dough loosens")).toBe("Step by step the dough loosens");
  });

  it("strips markdown-bold labels too", () => {
    expect(stripInstruction("**Step 4:** rest 20 minutes")).toBe("rest 20 minutes");
  });
});

describe("recipeImageUrls — 3 ratios, ≥50k px, absolute optimizer URLs", () => {
  it("the spec table itself honours the pixel floor", () => {
    for (const s of RECIPE_IMAGE_SPECS) {
      expect(s.w * s.h).toBeGreaterThanOrEqual(IMAGE_MIN_PIXELS);
    }
    expect(RECIPE_IMAGE_SPECS.map((s) => s.ratio)).toEqual(["1:1", "4:3", "16:9"]);
  });

  it("raster sources produce exactly three /_next/image URLs with w=720/800/1200", () => {
    const urls = recipeImageUrls("/img/recipes/x.jpg", BASE);
    expect(urls).toHaveLength(3);
    for (const u of urls) expect(u.startsWith(`${BASE}/_next/image?url=`)).toBe(true);
    expect(urls[0]).toContain(`url=${encodeURIComponent("/img/recipes/x.jpg")}`);
    expect(urls.map((u) => new URL(u).searchParams.get("w"))).toEqual(["720", "800", "1200"]);
  });

  it("SVG sources (optimizer refuses them by default) fall back to ONE direct URL", () => {
    expect(recipeImageUrls("/img/napoletana-pizza.svg", BASE)).toEqual([`${BASE}/img/napoletana-pizza.svg`]);
  });

  it("external remote URLs emit direct URLs (never 400 _next/image) and blank image falls back to OG card", () => {
    const ext = "https://www.themealdb.com/images/media/meals/wuyd2h1765655837.jpg";
    expect(recipeImageUrls(ext, BASE)).toEqual([ext]);
    expect(recipeImageUrls("", BASE)).toEqual([`${BASE}/opengraph-image`]);
  });
});

describe("buildRecipeJsonLd — required props", () => {
  const ld = buildRecipeJsonLd({ family: family(), variation: variation(), lang: "en", baseUrl: BASE });

  it("carries the Recipe skeleton", () => {
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("Recipe");
    expect(ld.name).toBe("Neapolitan Pizza");
    expect(ld.url).toBe(`${BASE}/recipes/napoletana-pizza/tradizionale`);
    expect(ld.recipeYield).toBe("4 servings");
    expect(Array.isArray(ld.recipeIngredient)).toBe(true);
    expect(Array.isArray(ld.recipeInstructions)).toBe(true);
    expect(ld.datePublished).toBe("2026-05-01T09:00:00.000Z");
    expect(ld.dateModified).toBe("2026-06-15T12:30:00.000Z");
  });

  it("uses the FA titles when lang=fa", () => {
    const fa = buildRecipeJsonLd({ family: family(), variation: variation(), lang: "fa", baseUrl: BASE });
    expect(fa.name).toBe("پیتزای ناپولیتان");
    expect(fa.recipeYield).toBe("4 پرس");
  });

  it("falls back to the Organization author when authorName is absent", () => {
    const org = (ld.author as Record<string, unknown>) ?? {};
    expect(org["@type"]).toBe("Organization");
    expect(org.name).toBe("BYTE");
    const person = buildRecipeJsonLd({
      family: family({ authorName: "Sara" }),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    }).author as Record<string, unknown>;
    expect(person["@type"]).toBe("Person");
    expect(person.name).toBe("Sara");
  });

  it("prepTime/cookTime/totalTime — total = prep + cook + rest", () => {
    expect(ld.prepTime).toBe("PT45M");
    expect(ld.cookTime).toBe("PT2M");
    expect(ld.totalTime).toBe(minToIso(45 + 2 + 4320)); // PT72H47M
    expect(ld.totalTime).toBe("PT72H47M");
  });

  it("target string is the yield fallback when servings is unknown", () => {
    const v = buildRecipeJsonLd({
      family: family({ servings: null }),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    });
    expect(v.recipeYield).toBe("6 × 250 g");
  });

  it("recipeCategory = vertical nameEn", () => {
    expect(ld.recipeCategory).toBe("Cooking");
  });

  it("recipeCuisine = FIRST heritage tag; OMITTED when none", () => {
    expect(ld.recipeCuisine).toBe("italian");
    const noHeritage = buildRecipeJsonLd({
      family: family({ tags: [{ name_fa: "گلوتن", name_en: "gluten", group: "allergen" }] }),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    });
    expect("recipeCuisine" in noHeritage).toBe(false);
  });

  it("keywords drop any tag equal to category/cuisine", () => {
    const ld2 = buildRecipeJsonLd({
      family: family({
        verticalNameEn: "Cooking",
        tags: [
          { name_fa: "ایتالیایی", name_en: "italian", group: "heritage" },
          { name_fa: "آشپزی", name_en: "cooking", group: null }, // equals category
          { name_fa: "گلوتن", name_en: "gluten", group: "allergen" },
        ],
      }),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    });
    expect(ld2.keywords).toBe("gluten");
  });

  it("FA keywords drop the cuisine tag too (by identity, not just by string)", () => {
    const fa = buildRecipeJsonLd({ family: family(), variation: variation(), lang: "fa", baseUrl: BASE });
    // heritage tag "ایتالیایی" IS the cuisine → excluded even though cuisine
    // value is its English name "italian"
    expect(fa.keywords).toBe("گلوتن, شام");
  });

  it("nutrition present with mapped keys; ABSENT when null", () => {
    const n = ld.nutrition as Record<string, unknown>;
    expect(n["@type"]).toBe("NutritionInformation");
    expect(n.calories).toBe("2500 kcal");
    expect(n.proteinContent).toBe("90 g");
    const noNut = buildRecipeJsonLd({
      family: family({ nutrition: null }),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    });
    expect("nutrition" in noNut).toBe(false);
  });

  it('recipeIngredient lines read "500 g farina 00" (pinned grams math)', () => {
    const ing = ld.recipeIngredient as string[];
    // total 1500 g across 162.8 pct → flour base 921.37… → 921/553/26 g
    expect(ing[0]).toBe("921 g farina 00");
    expect(ing[1]).toBe("553 g water");
    expect(ing[2]).toBe("26 g salt");
    const fa = buildRecipeJsonLd({ family: family(), variation: variation(), lang: "fa", baseUrl: BASE });
    expect((fa.recipeIngredient as string[])[0]).toBe("921 g آرد فارینا ۰۰");
  });

  it("preserves standard quantities/units and ratio parts instead of inventing grams", () => {
    const standard = buildRecipeJsonLd({
      family: family(),
      variation: variation({ measure_mode: "standard", formula: { target: { pieces: 0, weight_per_piece_g: 0 }, items: [
        { name_fa: "شیر", name_en: "milk", bakers_pct: 250, unit: "ml" },
      ] } }),
      lang: "en", baseUrl: BASE,
    });
    expect(standard.recipeIngredient).toEqual(["250 ml milk"]);

    const standardFa = buildRecipeJsonLd({
      family: family(),
      variation: variation({ measure_mode: "standard", formula: { target: { pieces: 0, weight_per_piece_g: 0 }, items: [
        { name_fa: "تخم‌مرغ تازه", name_en: "egg", bakers_pct: 3, unit: "piece" },
        { name_fa: "شیر", name_en: "milk", bakers_pct: 453.592, unit: "g" },
      ] } }),
      lang: "fa", baseUrl: BASE,
    });
    expect(standardFa.recipeIngredient).toEqual(["3 عدد تخم‌مرغ تازه", "453.59 گرم شیر"]);

    const ratio = buildRecipeJsonLd({
      family: family(),
      variation: variation({ measure_mode: "ratio", formula: { target: { pieces: 1, weight_per_piece_g: 100 }, items: [
        { name_fa: "قهوه", name_en: "coffee", bakers_pct: 2, unit: "part" },
      ] } }),
      lang: "en", baseUrl: BASE,
    });
    expect(ratio.recipeIngredient).toEqual(["2 part coffee"]);
  });

  it("omits calories when the serving count is unknown", () => {
    const unknownServings = buildRecipeJsonLd({
      family: family({ servings: null }), variation: variation(), lang: "en", baseUrl: BASE,
    });
    expect(unknownServings.nutrition).toMatchObject({ "@type": "NutritionInformation" });
    expect((unknownServings.nutrition as Record<string, unknown>).calories).toBeUndefined();
  });

  it("recipeInstructions = one HowToSection of positioned HowToSteps with sanitized text", () => {
    const sec = (ld.recipeInstructions as Record<string, unknown>[])[0];
    expect(sec["@type"]).toBe("HowToSection");
    expect(sec.name).toBe("Method");
    const steps = sec.itemListElement as Record<string, unknown>[];
    expect(steps[0]).toEqual({ "@type": "HowToStep", position: 1, text: "Dissolve the salt in water." });
    expect(steps[1].position).toBe(2);
  });

  it("strips labels from stored steps and SKIPS locked (gated) blocks", () => {
    const v = variation({
      steps: [
        { text_fa: "گام ۱: آب و نمک را حل کنید.", text_en: "Step 1: Dissolve the salt." },
        { text_fa: "مخمر را اضافه کنید.", text_en: "Add the yeast.", locked: true },
      ],
    });
    const fa = buildRecipeJsonLd({ family: family(), variation: v, lang: "fa", baseUrl: BASE });
    const sec = (fa.recipeInstructions as Record<string, unknown>[])[0];
    const steps = sec.itemListElement as Record<string, unknown>[];
    expect(steps).toHaveLength(1);
    expect(steps[0].text).toBe("آب و نمک را حل کنید.");
  });

  it("malformed input degrades to {} (never throws, never half-emits)", () => {
    expect(buildRecipeJsonLd({ family: { nope: 1 } as never, variation: variation(), lang: "en", baseUrl: BASE })).toEqual({});
  });

  it("emits schema.org aggregateRating ONLY when ratingCount > 0", () => {
    const withRating = buildRecipeJsonLd({
      family: family(),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
      rating: { ratingValue: 4.66, ratingCount: 14 },
    });
    expect(withRating.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.7,
      ratingCount: 14,
      bestRating: 5,
      worstRating: 1,
    });

    const zeroRating = buildRecipeJsonLd({
      family: family(),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
      rating: { ratingValue: 0, ratingCount: 0 },
    });
    expect("aggregateRating" in zeroRating).toBe(false);

    const noRating = buildRecipeJsonLd({
      family: family(),
      variation: variation(),
      lang: "en",
      baseUrl: BASE,
    });
    expect("aggregateRating" in noRating).toBe(false);
  });
});

describe("buildArticleJsonLd (SEO1b)", () => {
  const article = {
    slug: "first-article",
    title_fa: "اولین یادداشت",
    title_en: "First Note",
    excerpt_fa: "خلاصه فارسی",
    excerpt_en: "English excerpt",
    cover: "/img/cover.jpg",
    datePublished: "2026-04-02",
    dateModified: "2026-04-10T08:00:00.000Z",
    author: { name: "Sara", title: "Editor", slug: "sara" },
    tags: [{ name_fa: "تخمیر", name_en: "fermentation" }],
  };

  it("carries headline/author/dates/publisher BYTE", () => {
    const ld = buildArticleJsonLd({ article, lang: "fa", baseUrl: BASE });
    expect(ld["@type"]).toBe("Article");
    expect(ld.headline).toBe("اولین یادداشت");
    expect(ld.url).toBe(`${BASE}/log/first-article`);
    const author = ld.author as Record<string, unknown>;
    expect(author["@type"]).toBe("Person");
    expect(author.jobTitle).toBe("Editor");
    expect(author.url).toBe(`${BASE}/writers/sara`);
    const pub = ld.publisher as Record<string, unknown>;
    expect(pub["@type"]).toBe("Organization");
    expect(pub.name).toBe("BYTE");
    expect(ld.datePublished).toBe("2026-04-02");
    expect(ld.dateModified).toBe("2026-04-10T08:00:00.000Z");
    expect(ld.keywords).toBe("تخمیر");
  });

  it("Organization author when unattributed; dateModified falls back to published", () => {
    const ld = buildArticleJsonLd({
      article: { ...article, author: null, dateModified: null },
      lang: "en",
      baseUrl: BASE,
    });
    expect((ld.author as Record<string, unknown>)["@type"]).toBe("Organization");
    expect(ld.headline).toBe("First Note");
    expect(ld.dateModified).toBe("2026-04-02");
  });

  it("cover absent → NO image key; SVG cover rides the direct-URL fallback", () => {
    const noCover = buildArticleJsonLd({ article: { ...article, cover: null }, lang: "fa", baseUrl: BASE });
    expect("image" in noCover).toBe(false);
    const svg = buildArticleJsonLd({ article: { ...article, cover: "/img/x.svg" }, lang: "fa", baseUrl: BASE });
    expect(svg.image).toEqual([`${BASE}/img/x.svg`]);
  });

  it("NEVER emits aggregateRating/reviewCount", () => {
    const ld = buildArticleJsonLd({ article, lang: "fa", baseUrl: BASE });
    expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|reviewCount|ratingValue/i);
  });
});

describe("buildFaqJsonLd (SEO1b)", () => {
  const rows = [
    { q_fa: "چقدر بپزد؟", q_en: "How long?", a_fa: "۹۰ ثانیه", a_en: "90 seconds" },
    { q_fa: "", q_en: "", a_fa: "بی‌پاسخ", a_en: "" },
  ];

  it("lang picks the pair; rows empty in BOTH languages are dropped", () => {
    const fa = buildFaqJsonLd(rows, "fa");
    expect(fa?.["@type"]).toBe("FAQPage");
    const main = fa!.mainEntity as Record<string, unknown>[];
    expect(main).toHaveLength(1);
    expect(main[0].name).toBe("چقدر بپزد؟");
    expect((main[0].acceptedAnswer as Record<string, unknown>).text).toBe("۹۰ ثانیه");
    const en = buildFaqJsonLd(rows, "en");
    expect((en!.mainEntity as Record<string, unknown>[])[0].name).toBe("How long?");
  });

  it("empty/absent FAQ → null (page emits NO script at all)", () => {
    expect(buildFaqJsonLd([], "fa")).toBeNull();
    expect(buildFaqJsonLd(undefined, "fa")).toBeNull();
    expect(buildFaqJsonLd(rows.slice(1), "fa")).toBeNull(); // only the empty row
  });
});

describe("buildBreadcrumbJsonLd", () => {
  it("assigns dense 1..n positions and absolutizes relative hrefs", () => {
    const ld = buildBreadcrumbJsonLd(
      [
        { name: "خانه", url: "/" },
        { name: "دستورها", url: "/recipes" },
        { name: "پیتزا", url: `${BASE}/recipes/napoletana-pizza` },
      ],
      BASE,
    );
    expect(ld["@type"]).toBe("BreadcrumbList");
    const items = ld.itemListElement as Record<string, unknown>[];
    expect(items.map((i) => i.position)).toEqual([1, 2, 3]);
    expect(items[0].item).toBe(`${BASE}/`);
    expect(items[1].item).toBe(`${BASE}/recipes`);
    expect(items[2].item).toBe(`${BASE}/recipes/napoletana-pizza`); // absolute passes through
  });

  it("drops empty entries WITHOUT leaving position gaps", () => {
    const ld = buildBreadcrumbJsonLd(
      [{ name: "Home", url: "/" }, { name: "  ", url: "/x" }, { name: "Shop", url: "/shop" }],
      BASE,
    );
    const items = ld.itemListElement as Record<string, unknown>[];
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.position)).toEqual([1, 2]);
  });
});
