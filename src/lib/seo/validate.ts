/**
 * seo/validate.ts — the pure JSON-LD validation suite (SEO1c).
 *
 * These functions validate LD OBJECTS (the same shape buildRecipeJsonLd &
 * friends emit, or anything parsed back off a page): they run in vitest to
 * pin the builders' output AND can guard future writes. ZERO deps, ZERO IO.
 *
 * The zero-tolerance honesty rule (task-wide): aggregateRating /
 * reviewCount / ratingValue NEVER appear — BYTE has no real review data
 * yet, and a fabricated rating is worse than no rich result. Every
 * validator runs the same engagement check on the WHOLE subtree.
 */
import { IMAGE_MIN_PIXELS } from "./jsonld";

export interface LdResult {
  valid: boolean;
  errors: string[];
}

const ok = (errors: string[]): LdResult => ({ valid: errors.length === 0, errors });

const ISO_DURATION_RE =
  /^P(?!$)(?:\d+Y)?(?:\d+M)?(?:\d+W)?(?:\d+D)?(?:T(?!$)(?:\d+H)?(?:\d+M)?(?:\d+S)?)?$/;
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const ABSOLUTE_URL_RE = /^https?:\/\/\S+$/i;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** Zero-tolerance fabricated-engagement sweep over any LD subtree. */
function noFabricatedEngagement(root: unknown, e: string[]): void {
  if (/"(aggregateRating|reviewCount|ratingValue)"/i.test(JSON.stringify(root ?? null))) {
    e.push("fabricated engagement data: aggregateRating/reviewCount/ratingValue are never allowed without real reviews");
  }
}

function checkContextAndType(json: unknown, type: string, e: string[]): json is Json {
  if (!isObj(json)) {
    e.push("payload is not a JSON object");
    return false;
  }
  if (json["@context"] !== "https://schema.org") e.push('@context must be "https://schema.org"');
  if (json["@type"] !== type) e.push(`@type must be "${type}"`);
  return true;
}

function checkIsoDates(json: Json, e: string[]): void {
  for (const key of ["datePublished", "dateModified"]) {
    const v = json[key];
    if (v !== undefined && v !== null && !(typeof v === "string" && ISO_DATE_RE.test(v))) {
      e.push(`${key} must be an ISO-8601 date/datetime (got ${JSON.stringify(v)})`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Recipe                                                              */
/* ------------------------------------------------------------------ */

export interface RecipeValidateCtx {
  /** heritage-group tag names (either locale, any case). When provided, a
   *  present recipeCuisine MUST be one of them ("omitted or heritage"). */
  heritageNames?: string[];
}

/** Every image entry: strings pass (bare URLs cannot be measured here);
 *  ImageObject entries MUST declare width×height ≥ IMAGE_MIN_PIXELS. */
function checkImages(json: Json, e: string[]): void {
  const raw = json.image;
  const arr = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
  if (arr.length === 0) {
    e.push("image must be a non-empty array (or single image)");
    return;
  }
  for (const img of arr) {
    if (typeof img === "string") {
      if (!img.trim()) e.push("image contains an empty URL");
      continue;
    }
    if (isObj(img)) {
      const { width, height } = img;
      if (typeof width === "number" && typeof height === "number") {
        if (width * height < IMAGE_MIN_PIXELS) {
          e.push(`image ${width}x${height} under the ${IMAGE_MIN_PIXELS}px floor`);
        }
      } else if (typeof img.url !== "string" || !img.url.trim()) {
        e.push("ImageObject needs url (and measurable width/height when declared)");
      }
    } else {
      e.push("image entries must be URLs or ImageObjects");
    }
  }
}

function collectSteps(instructions: unknown): { position: unknown; text: unknown }[] {
  if (!Array.isArray(instructions)) return [];
  const steps: { position: unknown; text: unknown }[] = [];
  const pick = (b: Json) => ({ position: b.position, text: b.text });
  for (const block of instructions) {
    if (!isObj(block)) continue;
    if (block["@type"] === "HowToStep") steps.push(pick(block));
    else if (block["@type"] === "HowToSection" && Array.isArray(block.itemListElement))
      steps.push(...(block.itemListElement as unknown[]).filter(isObj).map(pick));
  }
  return steps;
}

export function validateRecipe(json: unknown, ctx?: RecipeValidateCtx): LdResult {
  const e: string[] = [];
  noFabricatedEngagement(json, e);
  if (!checkContextAndType(json, "Recipe", e)) return ok(e);

  if (!nonEmpty(json.name)) e.push("name is required");
  checkImages(json, e);
  checkIsoDates(json, e);

  for (const key of ["prepTime", "cookTime", "totalTime"]) {
    const v = json[key];
    if (typeof v !== "string" || !ISO_DURATION_RE.test(v)) {
      e.push(`${key} must be an ISO-8601 duration (got ${JSON.stringify(v)})`);
    }
  }

  if (!Array.isArray(json.recipeIngredient) || json.recipeIngredient.length === 0) {
    e.push("recipeIngredient must be a non-empty array");
  } else if (!json.recipeIngredient.every((line) => nonEmpty(line))) {
    e.push("recipeIngredient lines must be non-empty strings");
  }

  const steps = collectSteps(json.recipeInstructions);
  if (steps.length === 0) e.push("recipeInstructions must contain at least one HowToStep");
  steps.forEach((s, i) => {
    if (s.position !== i + 1) e.push(`instruction step ${i + 1} has position ${JSON.stringify(s.position)} (must be dense 1..n)`);
    if (!nonEmpty(s.text)) e.push(`instruction step ${i + 1} has empty text`);
  });

  if (json.nutrition !== undefined && json.nutrition !== null) {
    if (!isObj(json.nutrition) || json.nutrition["@type"] !== "NutritionInformation") {
      e.push("nutrition must be a NutritionInformation object");
    } else {
      for (const [key, v] of Object.entries(json.nutrition)) {
        if (key === "@type") continue;
        if (!(typeof v === "string" && /^\d+(\.\d+)?\s?(kcal|g|mg)$/.test(v))) {
          e.push(`nutrition.${key} must read "<number> <unit>" (got ${JSON.stringify(v)})`);
        }
      }
    }
  }

  const category = nonEmpty(json.recipeCategory) ? json.recipeCategory.trim().toLowerCase() : undefined;
  if (json.recipeCategory !== undefined && json.recipeCategory !== null && !nonEmpty(json.recipeCategory)) {
    e.push("recipeCategory, when present, must be a non-empty string");
  }
  if (json.recipeCuisine !== undefined && json.recipeCuisine !== null) {
    if (!nonEmpty(json.recipeCuisine)) e.push("recipeCuisine, when present, must be a non-empty string");
    else if (ctx?.heritageNames) {
      const allowed = new Set(ctx.heritageNames.map((n) => n.trim().toLowerCase()));
      if (!allowed.has((json.recipeCuisine as string).trim().toLowerCase())) {
        e.push("recipeCuisine must be omitted or come from the heritage tag group");
      }
    }
  }

  if (nonEmpty(json.keywords)) {
    const drop = new Set([category, nonEmpty(json.recipeCuisine) ? json.recipeCuisine.trim().toLowerCase() : undefined].filter(Boolean) as string[]);
    const dups = json.keywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k && drop.has(k));
    if (dups.length > 0) e.push(`keywords duplicate category/cuisine: ${dups.join(", ")}`);
  } else if (json.keywords !== undefined && json.keywords !== "") {
    e.push("keywords, when present, must be a non-empty string");
  }

  return ok(e);
}

/* ------------------------------------------------------------------ */
/* Article                                                             */
/* ------------------------------------------------------------------ */

export function validateArticle(json: unknown): LdResult {
  const e: string[] = [];
  noFabricatedEngagement(json, e);
  if (!checkContextAndType(json, "Article", e)) return ok(e);

  if (!nonEmpty(json.headline)) e.push("headline is required");
  const author = json.author;
  const authorName = Array.isArray(author) ? (isObj(author[0]) ? author[0].name : null) : isObj(author) ? author.name : null;
  if (!nonEmpty(authorName)) e.push("author is required (Person/Organization with a name)");
  if (typeof json.datePublished !== "string" || !ISO_DATE_RE.test(json.datePublished)) {
    e.push("datePublished is required as an ISO-8601 date/datetime");
  }
  checkIsoDates(json, e);
  if (json.image !== undefined) checkImages({ image: json.image } as Json, e);
  return ok(e);
}

/* ------------------------------------------------------------------ */
/* ItemList                                                            */
/* ------------------------------------------------------------------ */

export function validateItemList(json: unknown): LdResult {
  const e: string[] = [];
  noFabricatedEngagement(json, e);
  if (!checkContextAndType(json, "ItemList", e)) return ok(e);

  const items = json.itemListElement;
  if (!Array.isArray(items) || items.length === 0) {
    e.push("itemListElement must be a non-empty array");
    return ok(e);
  }
  let prev = 0;
  items.forEach((item, i) => {
    if (!isObj(item) || item["@type"] !== "ListItem") {
      e.push(`itemListElement[${i}] must be a ListItem`);
      return;
    }
    if (typeof item.position !== "number" || !Number.isInteger(item.position)) {
      e.push(`itemListElement[${i}].position must be an integer`);
    } else if (item.position <= prev) {
      e.push(`positions must be sequential (ascending, no duplicates): ${item.position} after ${prev}`);
    } else {
      prev = item.position as number;
    }
    if (!nonEmpty(item.name)) e.push(`itemListElement[${i}].name is required`);
    if (!(typeof item.url === "string" && ABSOLUTE_URL_RE.test(item.url))) {
      e.push(`itemListElement[${i}].url must be absolute (got ${JSON.stringify(item.url)})`);
    }
    if (item.image !== undefined && !(typeof item.image === "string" && ABSOLUTE_URL_RE.test(item.image))) {
      e.push(`itemListElement[${i}].image, when present, must be an absolute URL`);
    }
  });
  if (typeof json.numberOfItems === "number" && json.numberOfItems !== items.length) {
    e.push(`numberOfItems (${json.numberOfItems}) disagrees with itemListElement length (${items.length})`);
  }
  return ok(e);
}

/* ------------------------------------------------------------------ */
/* WebSite                                                             */
/* ------------------------------------------------------------------ */

export function validateWebSite(json: unknown): LdResult {
  const e: string[] = [];
  noFabricatedEngagement(json, e);
  if (!checkContextAndType(json, "WebSite", e)) return ok(e);

  if (!(typeof json.url === "string" && ABSOLUTE_URL_RE.test(json.url))) {
    e.push("url must be absolute");
  }
  const action = json.potentialAction;
  if (!isObj(action) || action["@type"] !== "SearchAction") {
    e.push("potentialAction must be a SearchAction");
    return ok(e);
  }
  const target = action.target;
  const urlTemplate = isObj(target) ? target.urlTemplate : undefined;
  if (typeof urlTemplate !== "string" || !ABSOLUTE_URL_RE.test(urlTemplate) || !urlTemplate.includes("{search_term_string}")) {
    e.push('target.urlTemplate must be an absolute URL containing "{search_term_string}"');
  }
  if (action["query-input"] !== "required name=search_term_string") {
    e.push('query-input must read "required name=search_term_string"');
  }
  return ok(e);
}
