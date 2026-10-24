import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const out = join(process.cwd(), ".cache", "recipe-bulk-raw.json");
const jsonHeaders = { "user-agent": "BYTE recipe research/1.0 (local development)" };

async function get(url) {
  const response = await fetch(url, { headers: jsonHeaders, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

function findRecipe(value) {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipe(item);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const type = value["@type"];
  if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) return value;
  return findRecipe(value["@graph"] ?? value.mainEntity ?? value.itemListElement ?? null);
}

function parseJsonLd(html, url) {
  const scripts = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of scripts) {
    try {
      const recipe = findRecipe(JSON.parse(match[1]));
      if (recipe) return recipe;
    } catch { /* another JSON-LD block can contain the recipe */ }
  }
  throw new Error(`Recipe JSON-LD missing: ${url}`);
}

function minutes(value) {
  if (!value) return null;
  const text = String(value);
  const iso = text.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (iso) return Math.round(Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0) + Number(iso[3] ?? 0) / 60);
  const hours = Number(text.match(/(\d+(?:\.\d+)?)\s*(?:h|hour)/i)?.[1] ?? 0);
  const mins = Number(text.match(/(\d+(?:\.\d+)?)\s*(?:m|min)/i)?.[1] ?? 0);
  const total = Math.round(hours * 60 + mins);
  return total > 0 ? total : null;
}

function yieldCount(value) {
  const match = String(value ?? "").match(/\d+/);
  return match ? Number(match[0]) : null;
}

function applyTiming(target, recipe) {
  const prep = minutes(recipe.prepTime);
  const cook = minutes(recipe.cookTime);
  const total = minutes(recipe.totalTime) ?? (prep !== null || cook !== null ? (prep ?? 0) + (cook ?? 0) : null);
  if (prep !== null) target.prepMin = prep;
  if (cook !== null) target.cookMin = cook;
  if (target.prepMin === null && target.cookMin === null && total !== null) {
    target.prepMin = Math.round(total / 3);
    target.cookMin = total - target.prepMin;
    target.timeSplitEstimated = true;
  }
  target.totalTimeMinutes = total;
  if (!target.servings) target.servings = yieldCount(recipe.recipeYield);
  target.sourceMetaRetrieved = true;
}

async function getRecipePage(url) {
  const response = await get(url);
  const html = await response.text();
  return parseJsonLd(html, url);
}

async function pool(items, limit, task) {
  const out = new Array(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      out[index] = await task(items[index]);
    }
  }));
  return out;
}

const iranSlugs = [
  "ghormeh-sabzi", "fesenjan", "gheimeh", "gheimeh-bademjan", "khoresht-bademjan",
  "kabab-koobideh", "joojeh-kabab", "chelow-tahdig", "zereshk-polo", "baghali-polo",
  "albaloo-polo", "sabzi-polo-mahi", "lubia-polo", "adas-polo", "tahchin",
  "ash-reshteh", "ash-jo", "abgoosht", "kuku-sabzi", "mirza-ghasemi",
];
const healthSlugs = [
  "almond-apricot-and-pumpkin-seed-granola", "braised-mixed-beans", "butterbean-pate",
  "caramelised-leek-quiche", "chicken-casserole", "fish-tea", "greek-homestyle-chicken",
  "hearty-minestrone-soup", "mushroom-risotto", "roast-cod-creamy-mushroom-lentils",
  "roasted-cauliflower-paneer-and-chickpea-curry", "salmon-pate", "vegetable-satay",
  "vegetable-wrap", "tuna-balls-tomato-sauce", "roast-squash-and-crunchy-chickpea-chicken-salad",
  "mini-crustless-squash-quiches", "herby-vegetable-quiche", "squash-and-lentil-salad-herby-yoghurt",
  "mexican-chicken-fajitas",
];
const breadIds = [
  "53284", "53529", "53456", "53460", "53476", "53564", "53556", "53563", "53272",
  "53552", "53286", "53408", "53560", "53471", "53566", "53308", "53226", "53448",
];
const dessertIds = [
  "53120", "53138", "53111", "53049", "52893", "53380", "52768", "53575", "53568",
  "53276", "53392", "53406", "53522", "53425", "53127", "53396", "52767", "53279",
  "53441", "52855", "52894", "52928", "53316", "53580", "52891",
];
const mealDbCooking = [
  ["Turkish", "Adana kebab"], ["Chinese", "Beef and Broccoli Stir-Fry"],
  ["Italian", "Fettuccine Alfredo"], ["Mexican", "Chicken Enchilada Casserole"],
  ["Greek", "Moussaka"], ["Moroccan", "Chicken Couscous"],
  ["Japanese", "Chicken Karaage"], ["British", "Bubble & Squeak"],
  ["Turkish", "Aubergine & hummus grills"], ["Chinese", "Chicken Fried Rice"],
];
const kingArthurUrls = [
  "https://www.kingarthurbaking.com/recipes/no-knead-crusty-white-bread-recipe",
  "https://www.kingarthurbaking.com/recipes/easy-everyday-sourdough-bread-recipe",
  "https://www.kingarthurbaking.com/recipes/classic-baguettes-recipe",
  "https://www.kingarthurbaking.com/recipes/sourdough-baguettes-recipe",
  "https://www.kingarthurbaking.com/recipes/artisan-sourdough-bread-made-with-a-stiff-starter-recipe",
  "https://www.kingarthurbaking.com/recipes/vermont-sourdough-recipe",
  "https://www.kingarthurbaking.com/recipes/big-and-bubbly-focaccia-recipe",
];

async function mealById(id) {
  const data = await (await get(`https://www.themealdb.com/api/json/v1/1/lookup.php?i=${id}`)).json();
  const meal = data.meals?.[0];
  if (!meal) throw new Error(`TheMealDB meal not found: ${id}`);
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`]?.trim();
    if (!name) continue;
    ingredients.push({ name, measure: meal[`strMeasure${i}`]?.trim() ?? "" });
  }
  const result = {
    provider: "TheMealDB",
    providerId: meal.idMeal,
    titleEn: meal.strMeal,
    area: meal.strArea || "",
    category: meal.strCategory || "",
    sourceUrl: meal.strSource || `https://www.themealdb.com/meal/${meal.idMeal}`,
    imageUrl: meal.strMealThumb || "",
    imageLicense: meal.strCreativeCommons || null,
    ingredients,
    instructionsEn: meal.strInstructions || "",
    servings: null,
    prepMin: null,
    cookMin: null,
    descriptionEn: "",
  };
  if (result.sourceUrl && !result.sourceUrl.includes("themealdb.com/meal/")) {
    try { applyTiming(result, await getRecipePage(result.sourceUrl)); }
    catch { result.sourceMetaRetrieved = false; }
  } else {
    result.sourceMetaRetrieved = false;
  }
  return result;
}

async function mealByAreaAndName([area, name]) {
  const data = await (await get(`https://www.themealdb.com/api/json/v1/1/filter.php?a=${encodeURIComponent(area)}`)).json();
  const meal = data.meals?.find((row) => row.strMeal.trim().toLowerCase() === name.toLowerCase());
  if (!meal) throw new Error(`TheMealDB item missing: ${area} / ${name}`);
  return mealById(meal.idMeal);
}

async function fetchBilingualIranian(slug) {
  const base = "https://iran2ube.com";
  const [en, fa] = await Promise.all([
    getRecipePage(`${base}/en/ashpazi/${slug}`),
    getRecipePage(`${base}/fa/ashpazi/${slug}`),
  ]);
  const pickSteps = (recipe) => (recipe.recipeInstructions ?? []).map((step) => typeof step === "string" ? step : step.text).filter(Boolean);
  const pickIngredients = (recipe) => (recipe.recipeIngredient ?? []).map((line) => String(line));
  const result = {
    provider: "iran2ube",
    providerId: slug,
    titleEn: en.name,
    titleFa: fa.name || en.alternateName || "",
    descriptionEn: en.description || "",
    descriptionFa: fa.description || "",
    sourceUrl: `${base}/en/ashpazi/${slug}`,
    imageUrl: "",
    area: "Iranian",
    category: en.recipeCategory || "",
    ingredientsEn: pickIngredients(en),
    ingredientsFa: pickIngredients(fa),
    instructionsEn: pickSteps(en),
    instructionsFa: pickSteps(fa),
    servings: Number.parseInt(String(en.recipeYield ?? "4"), 10) || 4,
    totalTime: en.totalTime || "",
    prepMin: null,
    cookMin: null,
  };
  applyTiming(result, en);
  return result;
}

async function fetchHealth(slug) {
  const url = `https://www.diabetes.org.uk/living-with-diabetes/recipes/${slug}`;
  const recipe = await getRecipePage(url);
  const result = {
    provider: "Diabetes UK",
    providerId: slug,
    titleEn: recipe.name,
    descriptionEn: recipe.description || "",
    sourceUrl: url,
    imageUrl: "",
    ingredients: (recipe.recipeIngredient ?? []).map((name) => ({ name: String(name), measure: "" })),
    instructionsEn: (recipe.recipeInstructions ?? []).map((step) => typeof step === "string" ? step : step.text).filter(Boolean),
    servings: Number.parseInt(String(recipe.recipeYield ?? "4"), 10) || 4,
    totalTime: recipe.totalTime || "",
    prepMin: null,
    cookMin: null,
    nutrition: recipe.nutrition ?? null,
  };
  applyTiming(result, recipe);
  return result;
}

async function fetchKingArthur(url) {
  const recipe = await getRecipePage(url);
  const result = {
    provider: "King Arthur Baking",
    providerId: url.split("/").filter(Boolean).at(-1),
    titleEn: recipe.name,
    descriptionEn: recipe.description || "",
    sourceUrl: url,
    imageUrl: "",
    ingredients: (recipe.recipeIngredient ?? []).map((line) => ({ name: String(line), measure: "" })),
    instructionsEn: (recipe.recipeInstructions ?? []).map((step) => typeof step === "string" ? step : step.text).filter(Boolean),
    servings: Number.parseInt(String(recipe.recipeYield ?? "1"), 10) || 1,
    totalTime: recipe.totalTime || "",
    prepMin: null,
    cookMin: null,
  };
  applyTiming(result, recipe);
  return result;
}

const iranian = await pool(iranSlugs, 4, fetchBilingualIranian);
const health = await pool(healthSlugs, 4, fetchHealth);
const breads = await pool(breadIds, 4, mealById);
const desserts = await pool(dessertIds, 4, mealById);
const cooking = await pool(mealDbCooking, 4, mealByAreaAndName);
const kingArthur = await pool(kingArthurUrls, 4, fetchKingArthur);

const groups = [
  ...iranian.map((item) => ({ ...item, vertical: "cooking" })),
  ...cooking.map((item) => ({ ...item, vertical: "cooking" })),
  ...breads.map((item) => ({ ...item, vertical: "bakery" })),
  ...kingArthur.map((item) => ({ ...item, vertical: "bakery" })),
  ...desserts.map((item) => ({ ...item, vertical: "pastry" })),
  ...health.map((item) => ({ ...item, vertical: "health" })),
];
if (groups.length !== 100) throw new Error(`Expected 100 recipes; got ${groups.length}`);
await mkdir(join(process.cwd(), ".cache"), { recursive: true });
await writeFile(out, JSON.stringify(groups, null, 2), "utf8");
const byVertical = Object.groupBy(groups, (row) => row.vertical);
console.log(JSON.stringify({ output: out, total: groups.length, verticals: Object.fromEntries(Object.entries(byVertical).map(([key, rows]) => [key, rows.length])), images: groups.filter((row) => row.imageUrl).length, sourceLinks: groups.filter((row) => row.sourceUrl).length }, null, 2));
