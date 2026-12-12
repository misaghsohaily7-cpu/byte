import { getReadingMinutes, normalizeFa, type SearchHit } from "@/data/shared";
import type {
  Article,
  ContentPlaylist,
  Ingredient,
  Product,
  RecipeFamily,
  Tag,
} from "@/data/types";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { articleTypeSearchText } from "@/lib/article-types";
import { articleSearchText, recipeSearchText } from "@/lib/public-content-filters";
import { averageRecipeDurationLabel } from "@/lib/recipe-family-summary";
import { toPersianDigits } from "@/lib/design/numbers";
import {
  CALCULATORS,
  CALCULATOR_CATEGORIES,
  getCalculatorCategoryKey,
} from "@/lib/tools/calculator-registry";

export type SearchCatalogInput = {
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
  ingredients: Ingredient[];
  tags: Tag[];
  playlists?: ContentPlaylist[];
  publicPlaylists?: PublicPlaylistSummary[];
};

const TYPE_TIE_ORDER: Record<SearchHit["type"], number> = {
  recipe: 0,
  tool: 1,
  playlist: 2,
  article: 3,
  product: 4,
  variation: 5,
};

const CULINARY_SYNONYM_GROUPS: string[][] = [
  ["پیتزا", "pizza", "ناپلی", "neapolitan", "خمیر پیتزا"],
  ["نان", "bread", "sourdough", "خمیرترش", "بربری", "سنگک", "فوکاچیا", "نانوایی"],
  ["قهوه", "coffee", "اسپرسو", "espresso", "دمی", "brew", "کاپوچینو", "لاته"],
  ["شیرینی", "کیک", "pastry", "cake", "cookie", "کوکی", "تارت", "دسر", "dessert"],
  ["مرغ", "chicken", "سوخاری", "بال"],
  ["رامن", "ramen", "نودل", "noodle", "سوپ"],
  ["تخمیر", "ferment", "fermentation", "خمیرمایه", "yeast", "مخمر"],
  ["هیدراتاسیون", "hydration", "اب", "water"],
  ["کالری", "تغذیه", "nutrition", "calories", "پروتئین"],
  ["محاسبه", "ماشین حساب", "مقیاس", "ترازو", "ابزار", "calculator", "scaler", "ratio", "tool"],
  ["شربت", "نوشیدنی", "syrup", "drink", "beverage", "موکتل"],
  ["قالب", "سینی", "فر", "pan", "oven", "دما", "temperature"],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of CULINARY_SYNONYM_GROUPS) {
  const normalized = group.map((term) => normalizeFa(term)).filter(Boolean);
  for (const term of normalized) {
    const others = normalized.filter((t) => t !== term);
    const prev = SYNONYM_LOOKUP.get(term) ?? [];
    SYNONYM_LOOKUP.set(term, Array.from(new Set([...prev, ...others])));
  }
}

function tokenizeNormalized(text: string): string[] {
  return normalizeFa(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ـ/g, "")
    .split(/[^a-z0-9\u0600-\u06FF]+/)
    .filter(Boolean);
}

/** Fast bounded Levenshtein distance <= 1 check for fuzzy typo tolerance. */
function isEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (la > lb) i += 1;
      else if (lb > la) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
}

type SearchDoc = {
  hit: SearchHit;
  titleNorm: string;
  titleTokens: string[];
  tagsNorm: string;
  summaryNorm: string;
  bodyNorm: string;
};

export function scoreSearchDoc(
  doc: Omit<SearchDoc, "hit">,
  rawQuery: string,
): number {
  const phrase = normalizeFa(rawQuery);
  if (!phrase) return 0;
  const terms = tokenizeNormalized(phrase);
  if (terms.length === 0) return 0;

  let score = 0;
  if (doc.titleNorm === phrase) score += 140;
  else if (doc.titleNorm.startsWith(phrase)) score += 95;
  else if (doc.titleNorm.includes(phrase)) score += 75;

  let matchedTerms = 0;

  for (const term of terms) {
    let termScore = 0;

    if (doc.titleNorm.includes(term)) {
      termScore = Math.max(termScore, 30);
    }
    if (doc.tagsNorm.includes(term)) {
      termScore = Math.max(termScore, 22);
    }
    if (doc.summaryNorm.includes(term)) {
      termScore = Math.max(termScore, 14);
    }
    if (doc.bodyNorm.includes(term)) {
      termScore = Math.max(termScore, 7);
    }

    // Cross-lingual synonym expansion fallback when exact term missed title/tags
    if (termScore === 0) {
      const synonyms = SYNONYM_LOOKUP.get(term) ?? [];
      for (const syn of synonyms) {
        if (doc.titleNorm.includes(syn)) {
          termScore = Math.max(termScore, 24);
          break;
        }
        if (doc.tagsNorm.includes(syn)) {
          termScore = Math.max(termScore, 18);
          break;
        }
        if (doc.summaryNorm.includes(syn)) {
          termScore = Math.max(termScore, 10);
          break;
        }
      }
    }

    // 1-char typo tolerance on title words for words >= 4 chars
    if (termScore === 0 && term.length >= 4) {
      if (doc.titleTokens.some((word) => isEditDistanceOne(term, word))) {
        termScore = 16;
      }
    }

    if (termScore > 0) {
      matchedTerms += 1;
      score += termScore;
    }
  }

  // Require ALL query terms to match (either directly, via synonym, or 1-typo)
  if (matchedTerms < terms.length) return 0;
  return score;
}

export function buildUnifiedSearchDocs(snapshot: SearchCatalogInput): SearchDoc[] {
  const ingredientsById = new Map(snapshot.ingredients.map((i) => [i.id, i]));
  const tagsBySlug = new Map(snapshot.tags.map((t) => [t.slug, t]));
  const categoriesByKey = new Map(CALCULATOR_CATEGORIES.map((c) => [c.key, c]));
  const docs: SearchDoc[] = [];

  for (const recipe of snapshot.recipes) {
    const metaFa = averageRecipeDurationLabel(recipe, true);
    const metaEn = averageRecipeDurationLabel(recipe, false);
    const titleNorm = normalizeFa(`${recipe.title_fa} ${recipe.title_en} ${recipe.slug}`);
    const tagStrings = recipe.tags
      .flatMap((slug) => {
        const tag = tagsBySlug.get(slug);
        return tag ? [slug, tag.name_fa, tag.name_en] : [slug];
      })
      .join(" ");

    docs.push({
      hit: {
        type: "recipe",
        slug: recipe.slug,
        titleFa: recipe.title_fa,
        titleEn: recipe.title_en,
        excerptFa: recipe.description_fa,
        excerptEn: recipe.description_en,
        image: recipe.image,
        vertical: recipe.vertical,
        tags: recipe.tags,
        metaFa,
        metaEn,
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(`${recipe.vertical} ${recipe.category} ${tagStrings}`),
      summaryNorm: normalizeFa(`${recipe.description_fa} ${recipe.description_en}`),
      bodyNorm: normalizeFa(recipeSearchText(recipe, ingredientsById, tagsBySlug)),
    });

    for (const variation of recipe.variations) {
      const varTitleNorm = normalizeFa(
        `${recipe.title_fa} ${variation.name_fa} ${recipe.title_en} ${variation.name_en} ${variation.slug}`,
      );
      docs.push({
        hit: {
          type: "variation",
          slug: variation.slug,
          recipeSlug: recipe.slug,
          titleFa: `${recipe.title_fa} — ${variation.name_fa}`,
          titleEn: `${recipe.title_en} — ${variation.name_en}`,
          excerptFa: recipe.description_fa,
          excerptEn: recipe.description_en,
          image: recipe.image,
          vertical: recipe.vertical,
          tags: recipe.tags,
        },
        titleNorm: varTitleNorm,
        titleTokens: tokenizeNormalized(varTitleNorm),
        tagsNorm: normalizeFa(`${recipe.vertical} ${variation.source ?? ""}`),
        summaryNorm: normalizeFa(`${recipe.description_fa} ${recipe.description_en}`),
        bodyNorm: normalizeFa([variation.slug, variation.name_fa, variation.name_en, variation.source ?? ""].join(" ")),
      });
    }
  }

  for (const tool of CALCULATORS) {
    if (tool.status !== "live") continue;
    const cat = categoriesByKey.get(getCalculatorCategoryKey(tool));
    const titleNorm = normalizeFa(`${tool.nameFa} ${tool.nameEn} ${tool.metaEn} ${tool.slug}`);
    docs.push({
      hit: {
        type: "tool",
        slug: tool.slug,
        titleFa: tool.nameFa,
        titleEn: tool.nameEn,
        excerptFa: tool.descFa,
        excerptEn: tool.descEn,
        vertical: tool.vertical,
        toolIcon: tool.icon,
        metaFa: cat ? `ابزار · ${cat.labelFa}` : "ابزار محاسبه‌گر",
        metaEn: cat ? `Tool · ${cat.labelEn}` : "Calculator",
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(`${tool.vertical} ${cat?.labelFa ?? ""} ${cat?.labelEn ?? ""} ابزار محاسبه‌گر calculator tool`),
      summaryNorm: normalizeFa(`${tool.descFa} ${tool.descEn}`),
      bodyNorm: normalizeFa(`${tool.slug} ${tool.descFa} ${tool.descEn}`),
    });
  }

  for (const article of snapshot.articles) {
    const minsFa = getReadingMinutes(article, "fa");
    const minsEn = getReadingMinutes(article, "en");
    const titleNorm = normalizeFa(`${article.title_fa} ${article.title_en} ${article.slug}`);
    const tagStrings = article.tags
      .flatMap((slug) => {
        const tag = tagsBySlug.get(slug);
        return tag ? [slug, tag.name_fa, tag.name_en] : [slug];
      })
      .join(" ");

    docs.push({
      hit: {
        type: "article",
        slug: article.slug,
        titleFa: article.title_fa,
        titleEn: article.title_en,
        excerptFa: article.excerpt_fa,
        excerptEn: article.excerpt_en,
        image: article.cover,
        vertical: article.vertical,
        tags: article.tags,
        metaFa: `${toPersianDigits(String(minsFa))} دقیقه مطالعه`,
        metaEn: `${minsEn} min read`,
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(
        `${article.vertical} ${tagStrings} ${articleTypeSearchText(article.tags)}`,
      ),
      summaryNorm: normalizeFa(`${article.excerpt_fa} ${article.excerpt_en}`),
      bodyNorm: normalizeFa(articleSearchText(article, tagsBySlug)),
    });
  }

  const indexedPlaylistSlugs = new Set<string>();
  for (const playlist of snapshot.playlists ?? []) {
    indexedPlaylistSlugs.add(playlist.slug);
    const count = playlist.items.length;
    const titleNorm = normalizeFa(`${playlist.title_fa} ${playlist.title_en} ${playlist.slug}`);
    docs.push({
      hit: {
        type: "playlist",
        slug: playlist.slug,
        titleFa: playlist.title_fa,
        titleEn: playlist.title_en,
        excerptFa: playlist.description_fa ?? "مجموعه دست‌چین‌شده در بایت",
        excerptEn: playlist.description_en ?? "Curated collection on BYTE",
        image: playlist.cover_image,
        metaFa: `${toPersianDigits(String(count))} مورد در پلی‌لیست`,
        metaEn: `${count} items`,
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(`پلی لیست مجموعه playlist collection ${playlist.kind}`),
      summaryNorm: normalizeFa(`${playlist.description_fa ?? ""} ${playlist.description_en ?? ""}`),
      bodyNorm: normalizeFa(playlist.items.map((i) => i.slug).join(" ")),
    });
  }

  for (const pl of snapshot.publicPlaylists ?? []) {
    if (indexedPlaylistSlugs.has(pl.slug)) continue;
    const count = pl.recipeCount + pl.articleCount + pl.productCount;
    const titleNorm = normalizeFa(`${pl.titleFa} ${pl.titleEn} ${pl.slug}`);
    docs.push({
      hit: {
        type: "playlist",
        slug: pl.slug,
        titleFa: pl.titleFa,
        titleEn: pl.titleEn,
        excerptFa: pl.descriptionFa ?? "مجموعه دست‌چین‌شده در بایت",
        excerptEn: pl.descriptionEn ?? "Curated collection on BYTE",
        image: pl.coverImage,
        metaFa: `${toPersianDigits(String(count))} مورد در پلی‌لیست`,
        metaEn: `${count} items`,
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(`پلی لیست مجموعه playlist collection ${pl.kind}`),
      summaryNorm: normalizeFa(`${pl.descriptionFa ?? ""} ${pl.descriptionEn ?? ""}`),
      bodyNorm: normalizeFa(`${pl.titleFa} ${pl.titleEn} ${pl.descriptionFa ?? ""} ${pl.descriptionEn ?? ""}`),
    });
  }

  for (const product of snapshot.products) {
    if (!product.published) continue;
    const titleNorm = normalizeFa(`${product.name_fa} ${product.name_en} ${product.slug}`);
    const priceFa = product.price_toman
      ? `${toPersianDigits(Number(product.price_toman).toLocaleString("en-US"))} تومان`
      : null;
    docs.push({
      hit: {
        type: "product",
        slug: product.slug,
        titleFa: product.name_fa,
        titleEn: product.name_en,
        excerptFa: product.blurb_fa,
        excerptEn: product.blurb_en,
        image: product.image,
        vertical: product.vertical,
        tags: product.tags,
        metaFa: priceFa ?? (product.in_stock ? "موجود در فروشگاه" : "ناموجود"),
        metaEn: product.price_toman ? `${Number(product.price_toman).toLocaleString("en-US")} Toman` : "Shop",
      },
      titleNorm,
      titleTokens: tokenizeNormalized(titleNorm),
      tagsNorm: normalizeFa(`${product.vertical} فروشگاه محصول shop ${product.tags.join(" ")}`),
      summaryNorm: normalizeFa(`${product.blurb_fa} ${product.blurb_en}`),
      bodyNorm: normalizeFa(`${product.blurb_fa} ${product.blurb_en} ${product.slug}`),
    });
  }

  return docs;
}

export function runUnifiedSearch(
  snapshot: SearchCatalogInput,
  query: string,
  precomputedDocs?: SearchDoc[],
): SearchHit[] {
  if (!normalizeFa(query)) return [];
  const docs = precomputedDocs ?? buildUnifiedSearchDocs(snapshot);
  const scored: Array<{ hit: SearchHit; score: number }> = [];
  for (const doc of docs) {
    const score = scoreSearchDoc(doc, query);
    if (score > 0) {
      scored.push({ hit: { ...doc.hit, score }, score });
    }
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      TYPE_TIE_ORDER[a.hit.type] - TYPE_TIE_ORDER[b.hit.type] ||
      a.hit.titleFa.localeCompare(b.hit.titleFa, "fa"),
  );
  return scored.map((entry) => entry.hit);
}
