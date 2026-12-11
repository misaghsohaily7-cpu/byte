export const NUTRITION_BACKFILL_SOURCE = "usda-reference-backfill";

export type NutritionPanel = {
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
};

const LEADING_SCRAPER_WORDS =
  /^(?:quarts?|cups?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|grams?|kg|ml|liters?|bunch(?:es)?|sprigs?|stalks?|heads?|cloves?|cans?|jars?|packages?|pinch(?:es)?|dash(?:es)?|slices?|pieces?|whole|large|medium|small|extra|fresh(?:ly)?|cracked|grated|chopped|diced|minced|sliced|shredded|melted|softened|chilled|cold|warm|hot|boiling|room temperature|fine|coarse|flaky|raw|ripe|unripe|peeled|seeded|pitted|boneless|skinless|lean|unsalted|of)\b\s*/i;

const TRAILING_NOTES = /\b(?:to taste|as needed|for serving|for garnish|optional)\b/gi;

/** Normalize a raw scraper ingredient phrase into a clean comparison key. */
export function normalizeIngredientPhrase(raw: string): string {
  let s = raw
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(TRAILING_NOTES, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip stacked leading measure/prep prefixes like "quarts vegetable oil" or "large fresh eggs"
  for (let i = 0; i < 4; i += 1) {
    const next = s.replace(LEADING_SCRAPER_WORDS, "").trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

/** High-confidence equivalents mapped to canonical registry IDs (verified against `canonicalById`). */
export const CANONICAL_INGREDIENT_ALIASES: Record<string, string> = {
  "kosher salt": "sea-salt",
  "sea salt": "sea-salt",
  "flaky salt": "sea-salt",
  "flaky sea salt": "sea-salt",
  "fine sea salt": "sea-salt",
  "table salt": "salt-table",
  salt: "salt-table",
  "granulated sugar": "sugar-white-granulated",
  "white sugar": "sugar-white-granulated",
  "caster sugar": "sugar-white-granulated",
  sugar: "sugar-white-granulated",
  "powdered sugar": "powdered-sugar",
  "icing sugar": "powdered-sugar",
  "confectioners sugar": "powdered-sugar",
  "brown sugar": "brown-sugar",
  "light brown sugar": "brown-sugar",
  "dark brown sugar": "brown-sugar",
  butter: "butter-unsalted",
  "unsalted butter": "butter-unsalted",
  "whole milk": "milk-whole-pasteurized",
  milk: "milk-whole-pasteurized",
  buttermilk: "buttermilk",
  "heavy cream": "heavy-cream",
  "heavy whipping cream": "heavy-cream",
  "double cream": "heavy-cream",
  "sour cream": "sour-cream",
  "cream cheese": "cream-cheese",
  yogurt: "yogurt",
  yoghurt: "yogurt",
  "plain yogurt": "yogurt",
  "greek yogurt": "greek-yogurt",
  egg: "egg-whole-fresh",
  eggs: "egg-whole-fresh",
  "whole egg": "egg-whole-fresh",
  "whole eggs": "egg-whole-fresh",
  "egg yolk": "egg-yolk",
  "egg yolks": "egg-yolk",
  "egg white": "egg-white",
  "egg whites": "egg-white",
  water: "water",
  ice: "ice-cubes",
  "ice cubes": "ice-cubes",
  garlic: "garlic",
  "garlic clove": "garlic",
  "garlic cloves": "garlic",
  "garlic powder": "garlic-powder",
  "onion powder": "onion-powder",
  onion: "onion",
  onions: "onion",
  "yellow onion": "onion",
  "yellow onions": "onion",
  "white onion": "onion",
  "red onion": "onion",
  shallot: "shallot",
  shallots: "shallot",
  "green onion": "green-onion",
  "green onions": "green-onion",
  scallion: "green-onion",
  scallions: "green-onion",
  "spring onion": "green-onion",
  "spring onions": "green-onion",
  leek: "leek",
  leeks: "leek",
  carrot: "carrot",
  carrots: "carrot",
  celery: "celery",
  potato: "potato",
  potatoes: "potato",
  "russet potato": "potato",
  "russet potatoes": "potato",
  "yukon gold potatoes": "potato",
  "sweet potato": "sweet-potato",
  "sweet potatoes": "sweet-potato",
  tomato: "tomato",
  tomatoes: "tomato",
  "tomato paste": "tomato-paste",
  "tomato passata": "tomato-passata",
  ketchup: "ketchup",
  mayonnaise: "mayonnaise",
  mayo: "mayonnaise",
  mustard: "mustard",
  "soy sauce": "soy-sauce",
  worcestershire: "worcestershire-sauce",
  "worcestershire sauce": "worcestershire-sauce",
  "fish sauce": "fish-sauce",
  "hoisin sauce": "hoisin-sauce",
  hoisin: "hoisin-sauce",
  miso: "miso-paste",
  "miso paste": "miso-paste",
  "olive oil": "olive-oil",
  "extra virgin olive oil": "olive-oil-extra-virgin",
  "canola oil": "canola-oil",
  "rapeseed oil": "canola-oil",
  "sunflower oil": "sunflower-oil",
  "corn oil": "corn-oil",
  "coconut oil": "coconut-oil",
  "sesame oil": "sesame-oil",
  "avocado oil": "avocado-oil",
  "rice vinegar": "rice-vinegar",
  "rice wine vinegar": "rice-vinegar",
  "red wine vinegar": "red-wine-vinegar",
  "apple cider vinegar": "apple-cider-vinegar",
  "balsamic vinegar": "balsamic-vinegar",
  "lemon juice": "lemon-juice-fresh-ablimoo",
  lemon: "lemon",
  lemons: "lemon",
  lime: "lime",
  limes: "lime",
  "ground beef": "beef-ground-lean",
  beef: "beef",
  "chicken breast": "chicken-breast-boneless",
  "chicken breasts": "chicken-breast-boneless",
  "chicken thigh": "chicken-thigh",
  "chicken thighs": "chicken-thigh",
  "chicken wing": "chicken-wing",
  "chicken wings": "chicken-wing",
  "chicken stock": "chicken-stock",
  "chicken broth": "chicken-stock",
  "beef stock": "beef-stock",
  "beef broth": "beef-stock",
  "vegetable stock": "vegetable-stock",
  "vegetable broth": "vegetable-stock",
  "black pepper": "black-pepper",
  "black peppercorn": "black-pepper",
  "black peppercorns": "black-pepper",
  parsley: "herb-jafari-parsley",
  "flat leaf parsley": "herb-jafari-parsley",
  cilantro: "herb-geshniz-coriander",
  coriander: "herb-geshniz-coriander",
  dill: "herb-shivid-dill",
  basil: "herb-basil-fresh",
  "dried basil": "basil-dried",
  "bay leaf": "herb-bay-leaf-dried",
  "bay leaves": "herb-bay-leaf-dried",
  chives: "herb-chives-fresh",
  "dried oregano": "oregano-dried",
  "dried thyme": "thyme",
  "dried rosemary": "rosemary",
  "vanilla extract": "vanilla-extract",
  "baking powder": "baking-powder",
  "baking soda": "baking-soda",
  "bicarbonate of soda": "baking-soda",
  cornstarch: "cornstarch",
  "corn starch": "cornstarch",
  "cocoa powder": "cocoa-powder-unsweetened",
  "unsweetened cocoa powder": "cocoa-powder-unsweetened",
  honey: "honey",
  "maple syrup": "maple-syrup",
  molasses: "molasses",
  "active dry yeast": "yeast-active-dry",
  "instant yeast": "instant-yeast",
  "dry yeast": "dry-yeast",
  "fresh yeast": "fresh-yeast",
  "bread flour": "bread-flour",
  "whole wheat flour": "whole-wheat-flour",
  "pastry flour": "flour-pastry-cake",
  "cake flour": "flour-pastry-cake",
  "parmesan cheese": "parmesan-cheese",
  parmesan: "parmesan-cheese",
  "parmigiano reggiano": "parmesan-cheese",
  "cheddar cheese": "cheddar-cheese",
  cheddar: "cheddar-cheese",
  mozzarella: "mozzarella-cheese",
  "mozzarella cheese": "mozzarella-cheese",
  "feta cheese": "feta-cheese",
  feta: "feta-cheese",
  "goat cheese": "goat-cheese",
  ricotta: "ricotta",
  mascarpone: "mascarpone",
  paneer: "paneer",
  breadcrumbs: "breadcrumbs",
  "bread crumbs": "breadcrumbs",
  panko: "panko",
  "basmati rice": "basmati-rice",
  "jasmine rice": "jasmine-rice",
  rice: "rice",
  "white rice": "rice",
  pasta: "pasta",
  noodles: "noodles",
  "rice noodles": "rice-noodles",
  oats: "oats",
  "rolled oats": "oats",
  couscous: "couscous",
  quinoa: "quinoa",
  cornmeal: "cornmeal",
  polenta: "cornmeal",
  tofu: "tofu",
  shrimp: "shrimp",
  salmon: "salmon",
  tuna: "tuna",
  cod: "cod",
  duck: "duck",
  turkey: "turkey",
  lamb: "lamb",
  spinach: "spinach",
  broccoli: "broccoli",
  cauliflower: "cauliflower",
  cabbage: "cabbage",
  mushroom: "mushroom",
  mushrooms: "mushroom",
  "bell pepper": "bell-pepper",
  "bell peppers": "bell-pepper",
  cucumber: "cucumber",
  eggplant: "eggplant",
  aubergine: "eggplant",
  zucchini: "zucchini",
  courgette: "zucchini",
  ginger: "ginger-root",
  "ginger root": "ginger-root",
  "ground ginger": "ginger-powder",
  cinnamon: "cinnamon",
  "ground cinnamon": "cinnamon",
  paprika: "paprika",
  cumin: "cumin",
  "ground cumin": "cumin",
  nutmeg: "nutmeg",
  allspice: "allspice",
  cloves: "cloves",
  turmeric: "turmeric",
  "ground turmeric": "turmeric",
  "ground black pepper": "black-pepper",
  "star anise": "star-anise",
  "sesame seeds": "sesame-seeds",
  "poppy seeds": "poppy-seeds",
  "pumpkin seeds": "pumpkin-seeds",
  "sunflower seeds": "sunflower-seeds",
  almond: "almond",
  almonds: "almond",
  "ground almonds": "almond",
  "flaked almonds": "almond",
  walnut: "walnut-kernel",
  walnuts: "walnut-kernel",
  pecan: "pecans",
  pecans: "pecans",
  cashew: "cashew",
  cashews: "cashew",
  peanuts: "peanuts",
  "pine nuts": "pine-nuts",
  chickpeas: "chickpeas-iranian-labeh",
  chickpea: "chickpeas-iranian-labeh",
  "red lentils": "red-lentils",
  "green lentils": "green-lentils",
};

const FORM_MODIFIERS = [
  "powder", "sauce", "paste", "oil", "vinegar", "extract", "syrup", "juice",
  "broth", "stock", "flour", "starch", "cream", "cheese", "butter", "milk",
  "flakes", "dried", "smoked", "roasted", "pickled", "candied",
];

function stripSimplePlural(phrase: string): string {
  if (phrase.endsWith("ies") && phrase.length > 4) return `${phrase.slice(0, -3)}y`;
  if (phrase.endsWith("oes") && phrase.length > 4) return phrase.slice(0, -2);
  if (phrase.endsWith("s") && !phrase.endsWith("ss") && phrase.length > 3) return phrase.slice(0, -1);
  return phrase;
}

/** Resolve an imported (`jw-*` / `online-*`) ingredient to an existing canonical ID, or null if distinct/ambiguous. */
export function resolveCanonicalTarget(
  ing: { id: string; nameEn: string },
  canonicalById: ReadonlyMap<string, { id: string; nameEn: string }>,
): string | null {
  if (!ing.id.startsWith("jw-") && !ing.id.startsWith("online-")) return null;

  const rawLower = ing.nameEn.toLowerCase();
  if (/\b(?:and|or|with|without)\b|\/|,/.test(rawLower)) return null;

  const strippedId = ing.id.replace(/^(?:jw|online)-/, "");
  const normName = normalizeIngredientPhrase(ing.nameEn);
  const rawCompact = rawLower.replace(/[^a-z0-9]+/g, " ").trim();

  const tryPick = (candidateId: string | undefined): string | null => {
    if (!candidateId) return null;
    const target = canonicalById.get(candidateId);
    if (!target) return null;
    const targetLower = target.nameEn.toLowerCase();
    // Guard against merging distinct culinary forms (e.g., "garlic powder" -> "garlic")
    for (const mod of FORM_MODIFIERS) {
      const inSrc = normName.includes(mod) || rawLower.includes(mod);
      const inTarget = targetLower.includes(mod) || target.id.includes(mod);
      if (
        inSrc !== inTarget &&
        !(mod === "dried" && /^(?:herb-bay-leaf-dried|thyme|rosemary|oregano-dried|basil-dried)$/.test(target.id))
      ) {
        return null;
      }
    }
    return target.id;
  };

  for (const key of [rawCompact, normName, stripSimplePlural(normName)]) {
    const aliasTarget = tryPick(CANONICAL_INGREDIENT_ALIASES[key]);
    if (aliasTarget) return aliasTarget;
  }

  for (const cand of [
    strippedId,
    normName.replace(/\s+/g, "-"),
    stripSimplePlural(normName).replace(/\s+/g, "-"),
  ]) {
    const direct = tryPick(cand);
    if (direct) return direct;
  }

  for (const target of canonicalById.values()) {
    const tNorm = normalizeIngredientPhrase(target.nameEn);
    if (tNorm && (tNorm === normName || stripSimplePlural(tNorm) === stripSimplePlural(normName))) {
      const checked = tryPick(target.id);
      if (checked) return checked;
    }
  }

  return null;
}

const p = (
  caloriesPer100g: number,
  proteinPer100g: number,
  carbsPer100g: number,
  fatPer100g: number,
  fiberPer100g = 0,
): NutritionPanel => ({
  caloriesPer100g,
  proteinPer100g,
  carbsPer100g,
  fatPer100g,
  fiberPer100g,
});

// Ordered from most specific phrases to broader food-family rules (USDA SR Legacy per-100g basis).
const NUTRITION_RULES: Array<[RegExp, NutritionPanel]> = [
  // Zero-calorie / water / salts / mineral leavening
  [/\b(?:water|ice|soda water|club soda|seltzer)\b/, p(0, 0, 0, 0, 0)],
  [/\b(?:salt|baking soda|bicarbonate|cream of tartar|yeast extract|msg|monosodium glutamate|liquid smoke)\b/, p(0, 0, 0, 0, 0)],

  // Pure oils & cooking fats
  [/\b(?:vegetable|canola|olive|sesame|sunflower|corn|peanut|coconut|avocado|grapeseed|safflower|chili|frying|cooking|neutral|salad)\s*oil\b|\boil\b/, p(884, 0, 0, 100, 0)],
  [/\bshortening\b|\blard\b|\btallow\b|\bschmaltz\b|\bduck fat\b|\bbacon fat\b|\bclarified butter\b|\bghee\b/, p(884, 0, 0, 100, 0)],
  [/\bcooking spray\b/, p(884, 0, 0, 100, 0)],
  [/\bbutter\b/, p(717, 0.9, 0.1, 81.1, 0)],
  [/\bmargarine\b/, p(717, 0.2, 0.7, 80.7, 0)],
  [/\bmayo(?:nnaise)?\b|\baioli\b/, p(680, 1, 0.6, 74.9, 0)],

  // Condiments, sauces & broths
  [/\bsoy sauce\b|\btamari\b/, p(53, 8.1, 4.9, 0.6, 0.8)],
  [/\bworcestershire\b/, p(78, 0, 19.5, 0, 0)],
  [/\boyster sauce\b/, p(51, 1.4, 10.9, 0.3, 0)],
  [/\bhoisin\b/, p(220, 3.2, 44.1, 3.4, 2.7)],
  [/\bfish sauce\b/, p(35, 5.1, 3.6, 0, 0)],
  [/\bketchup\b|\bcatsup\b/, p(112, 1.7, 25.8, 0.3, 0.3)],
  [/\bbbq sauce\b|\bbarbecue sauce\b|\bteriyaki\b/, p(150, 1.5, 34, 0.5, 0.5)],
  [/\bhot sauce\b|\bsriracha\b|\bsambal\b|\btabasco\b|\bgochujang\b/, p(93, 2, 18, 0.8, 2.5)],
  [/\bmustard\b(?!.*seed)/, p(66, 4.4, 5.3, 3.3, 3.3)],
  [/\bmiso\b/, p(199, 11.7, 26.5, 6, 5.4)],
  [/\btahini\b|\bsesame paste\b/, p(595, 17, 21.2, 53.8, 9.3)],
  [/\bpeanut butter\b|\balmond butter\b|\bnut butter\b/, p(588, 25.1, 20, 50.4, 6)],
  [/\bvinegar\b/, p(21, 0, 0.9, 0, 0)],
  [/\bbroth\b|\bstock\b|\bdashi\b|\bconsomm/, p(15, 1.5, 1, 0.5, 0)],
  [/\btomato paste\b/, p(82, 4.3, 18.9, 0.5, 4.1)],
  [/\bmarinara\b|\btomato sauce\b|\bpassata\b|\bcrushed tomato|\bpomodoro\b|\bsalsa\b/, p(29, 1.3, 5.6, 0.2, 1.5)],
  [/\bcoconut milk\b/, p(230, 2.3, 5.5, 23.8, 2.2)],
  [/\bcoconut cream\b/, p(330, 3.6, 6.7, 34.7, 2.2)],
  [/\bhummus\b/, p(166, 7.9, 14.3, 9.6, 6)],
  [/\bpesto\b/, p(420, 5, 6, 42, 2)],
  [/\bchutney\b|\bjam\b|\bjelly\b|\bmarmalade\b|\bpreserves\b/, p(250, 0.4, 65, 0.1, 1)],

  // Alcohol
  [/\bsake\b|\bmirin\b/, p(134, 0.5, 5, 0, 0)],
  [/\b(?:white|red|cooking|rice)?\s*wine\b|\bsherry\b|\bvermouth\b|\bmarsala\b/, p(83, 0.1, 2.6, 0, 0)],
  [/\bbeer\b|\blager\b|\bale\b|\bstout\b/, p(43, 0.5, 3.6, 0, 0)],
  [/\b(?:bourbon|whiskey|rum|vodka|brandy|cognac|tequila|gin|liquor|liqueur)\b/, p(231, 0, 0, 0, 0)],

  // Extracts, chocolate & baking additives
  [/\bvanilla.*extract\b|\balmond extract\b|\bextract\b/, p(288, 0.1, 12.7, 0.1, 0)],
  [/\bvanilla bean\b/, p(288, 0.1, 12.7, 0.1, 0)],
  [/\bcocoa powder\b|\bcacao\b/, p(228, 19.6, 57.9, 13.7, 37)],
  [/\bwhite chocolate\b/, p(539, 5.9, 59.2, 32.1, 0.2)],
  [/\bmilk chocolate\b/, p(535, 7.7, 59.4, 29.7, 3.4)],
  [/\bchocolate\b/, p(546, 4.9, 61.2, 31.3, 7)],
  [/\bbaking powder\b/, p(53, 0, 27.7, 0, 0.2)],
  [/\bgelatin\b/, p(335, 85.6, 0, 0.1, 0)],
  [/\byeast\b/, p(325, 40.4, 41.2, 7.6, 26.9)],

  // Dairy & eggs
  [/\bparmesan\b|\bparmigiano\b|\bpecorino\b|\bgrana\b|\bromano\b/, p(431, 38.5, 4.1, 28.6, 0)],
  [/\bamerican cheese\b|\bprocessed cheese\b|\bvelveeta\b/, p(371, 18.1, 5.5, 31.3, 0)],
  [/\bcheddar\b|\bgruyere\b|\bswiss\b|\bgouda\b|\bprovolone\b|\bmonterey\b|\bpepper jack\b|\bcolby\b|\bcomte\b|\bmanchego\b/, p(403, 24.9, 1.3, 33.1, 0)],
  [/\bmozzarella\b|\bburrata\b|\bqueso fresco\b|\bqueso\b|\bhalloumi\b/, p(280, 22.2, 2.2, 17.1, 0)],
  [/\bfeta\b|\bgoat cheese\b|\bch[eè]vre\b|\bblue cheese\b|\bgorgonzola\b/, p(264, 14.2, 4.1, 21.3, 0)],
  [/\bcream cheese\b|\bmascarpone\b|\bricotta\b|\bcottage cheese\b|\blabneh\b/, p(342, 5.9, 4.1, 34.2, 0)],
  [/\bcheese\b/, p(350, 22, 2.5, 28, 0)],
  [/\bheavy.*cream\b|\bwhipping cream\b|\bdouble cream\b|\bcreme fraiche\b/, p(340, 2.8, 2.8, 36.1, 0)],
  [/\bsour cream\b|\bmexican crema\b/, p(198, 2.4, 4.6, 19.4, 0)],
  [/\bhalf and half\b/, p(131, 3, 4.3, 11.5, 0)],
  [/\bcondensed milk\b/, p(321, 7.9, 54.4, 8.7, 0)],
  [/\bevaporated milk\b/, p(134, 6.8, 10, 7.6, 0)],
  [/\byogurt\b|\byoghurt\b|\bkefir\b/, p(59, 10.2, 3.6, 0.4, 0)],
  [/\bbuttermilk\b|\bdoogh\b/, p(40, 3.3, 4.8, 0.9, 0)],
  [/\bmilk\b/, p(61, 3.2, 4.8, 3.3, 0)],
  [/\begg yolk/, p(322, 15.9, 3.6, 26.5, 0)],
  [/\begg white/, p(52, 10.9, 0.7, 0.2, 0)],
  [/\begg/, p(143, 12.6, 0.7, 9.5, 0)],

  // Sugars & sweeteners
  [/\bhoney\b|\bmaple syrup\b|\bagave\b|\bcorn syrup\b|\bmolasses\b|\bsyrup\b/, p(304, 0.3, 82.4, 0, 0.2)],
  [/\bsugar\b|\bjaggery\b|\bpiloncillo\b/, p(387, 0, 100, 0, 0)],

  // Flours, starches, grains & breads
  [/\balmond flour\b|\balmond meal\b/, p(571, 21.4, 21.4, 50, 10.7)],
  [/\bcornstarch\b|\bpotato starch\b|\btapioca\b|\barrowroot\b|\bflour\b|\bsemolina\b/, p(364, 10.3, 76.3, 1, 2.7)],
  [/\bbreadcrumbs\b|\bbread crumbs\b|\bpanko\b|\bcroutons\b|\bcrackers\b/, p(395, 13.3, 71.9, 5.3, 4.5)],
  [/\bbun\b|\broll\b|\bbread\b|\btortilla\b|\bpita\b|\bnaan\b|\bbaguette\b|\bbrioche\b|\bmuffin\b/, p(265, 9, 49, 3.2, 2.7)],
  [/\bpasta\b|\bspaghetti\b|\bmacaroni\b|\bpenne\b|\bfettuccine\b|\bnoodles\b|\bramen\b|\budon\b|\bsoba\b|\borzo\b/, p(371, 13, 74.7, 1.5, 3.2)],
  [/\brice\b|\boats\b|\boatmeal\b|\bquinoa\b|\bcouscous\b|\bbulgur\b|\bfarro\b|\bbarley\b|\bcornmeal\b|\bpolenta\b|\bmillet\b/, p(365, 7.1, 80, 0.7, 1.3)],

  // Proteins — meats, poultry, seafood, soy
  [/\bbacon\b|\bpancetta\b|\bguanciale\b|\bprosciutto\b|\bpepperoni\b|\bsalami\b/, p(541, 37, 1.4, 41.8, 0)],
  [/\bsausage\b|\bchorizo\b|\bhot dog\b|\bandouille\b/, p(301, 13.8, 2.5, 26.2, 0)],
  [/\bground beef\b|\bbeef chuck\b|\bbrisket\b|\bribeye\b|\bsteak\b|\bshort rib\b|\bbeef\b|\bveal\b|\boftail\b|\boxtail\b/, p(250, 26.1, 0, 15.4, 0)],
  [/\bpork\b|\bham\b|\bcarnitas\b/, p(242, 27.3, 0, 13.9, 0)],
  [/\blamb\b|\bgoat\b|\bmutton\b/, p(258, 25.6, 0, 16.5, 0)],
  [/\bduck\b/, p(337, 19, 0, 28.4, 0)],
  [/\bchicken thigh|\bchicken wing|\bchicken drum|\bturkey\b/, p(209, 25.9, 0, 10.9, 0)],
  [/\bchicken\b/, p(165, 31, 0, 3.6, 0)],
  [/\bsalmon\b|\bmackerel\b|\bsardine|\btrout\b/, p(208, 20.4, 0, 13.4, 0)],
  [/\btuna\b|\bcod\b|\btilapia\b|\bhalibut\b|\bsea bass\b|\bsnapper\b|\bfish\b/, p(105, 23, 0, 0.9, 0)],
  [/\bshrimp\b|\bprawn|\bcrab\b|\blobster\b|\bscallop|\bmussel|\bclam\b|\boyster\b|\bsquid\b|\bcalamari\b|\boctopus\b/, p(99, 20.9, 0.2, 0.3, 0)],
  [/\btofu\b|\btempeh\b/, p(76, 8.1, 1.9, 4.8, 0.3)],

  // Nuts, seeds & legumes
  [/\bpeanuts?\b|\balmonds?\b|\bwalnuts?\b|\bpecans?\b|\bpistachio|\bcashew|\bhazelnut|\bmacadamia|\bpine nut|\bnuts\b/, p(607, 20, 21, 54, 7)],
  [/\bsesame\b|\bpumpkin seed|\bsunflower seed|\bchia\b|\bflax\b|\bhemp seed|\bpoppy seed/, p(573, 17.7, 23.4, 49.7, 11.8)],
  [/\b(?:black|kidney|pinto|navy|cannellini|garbanzo|chickpea|lentil|split pea|edamame|bean)\b/, p(341, 21.6, 62.4, 1.4, 15.2)],

  // Dried spices & dried herbs vs fresh herbs
  [/\bchili powder\b|\bcayenne\b|\bpaprika\b|\bcumin\b|\bcoriander\b|\bturmeric\b|\bcardamom\b|\bcinnamon\b|\bnutmeg\b|\ballspice\b|\bcloves?\b|\bfive spice\b|\bgaram masala\b|\bcurry powder\b|\bwhite pepper\b|\bblack pepper\b|\bpeppercorns?\b|\bgarlic powder\b|\bonion powder\b|\bginger powder\b|\boregano\b|\bthyme\b|\brosemary\b|\bsage\b|\bdried \w+|\bseasoning\b|\bspices?\b/, p(275, 11, 55, 6, 26)],
  [/\bparsley\b|\bcilantro\b|\bbasil\b|\bdill\b|\bmint\b|\bchives?\b|\btarragon\b|\bsorrel\b|\bherbs?\b/, p(30, 3.2, 4.9, 0.6, 3.2)],

  // Produce (vegetables & fruits)
  [/\bavocados?\b/, p(160, 2, 8.5, 14.7, 6.7)],
  [/\bolives?\b/, p(115, 0.8, 6.3, 10.7, 3.2)],
  [/\bgarlic\b/, p(149, 6.4, 33.1, 0.5, 2.1)],
  [/\bginger\b/, p(80, 1.8, 17.8, 0.8, 2)],
  [/\bpotato(?:es)?\b|\byams?\b|\bcassava\b|\bplantains?\b/, p(77, 2, 17.5, 0.1, 2.2)],
  [/\bonions?\b|\bshallots?\b|\bleeks?\b|\bscallions?\b/, p(40, 1.1, 9.3, 0.1, 1.7)],
  [/\bcarrots?\b|\bbeets?\b|\bbeetroots?\b|\bturnips?\b|\bparsnips?\b|\bradishes?\b/, p(41, 0.9, 9.6, 0.2, 2.8)],
  [/\bspinach\b|\bkale\b|\blettuce\b|\barugula\b|\bcabbage\b|\bbok choy\b|\bcelery\b|\bcucumbers?\b|\bzucchini\b|\bcourgettes?\b|\beggplants?\b|\baubergines?\b|\btomato(?:es)?\b|\bbell peppers?\b|\bjalapenos?\b|\bchilis?\b|\bchilies\b|\bmushrooms?\b|\bbroccoli\b|\bcauliflower\b|\basparagus\b|\bgreen beans?\b|\bpeas?\b|\bokra\b|\bsquash\b|\bpeppers?\b/, p(25, 1.8, 4.5, 0.3, 2)],
  [/\braisins?\b|\bdates?\b|\bfigs?\b|\bprunes?\b|\bdried fruit\b|\bapricots?\b/, p(299, 3.1, 79.2, 0.5, 3.7)],
  [/\bbananas?\b|\bmangos?\b|\bmangoes\b|\bapples?\b|\bpears?\b|\bpeaches\b|\boranges?\b|\blemons?\b|\blimes?\b|\bberries\b|\bstrawberr|\bblueberr|\braspberr|\bblackberr|\bcherr|\bpineapple\b|\bwatermelon\b|\bmelon\b|\bgrapes?\b/, p(52, 0.6, 13.8, 0.2, 2.4)],
];

const FALLBACK_BY_TYPE: Record<string, NutritionPanel> = {
  water: p(0, 0, 0, 0, 0),
  salt: p(0, 0, 0, 0, 0),
  fat: p(884, 0, 0, 100, 0),
  flour: p(364, 10.3, 76.3, 1, 2.7),
  grain: p(360, 9.5, 75, 1.5, 3.2),
  sweetener: p(387, 0, 100, 0, 0),
  dairy: p(180, 10, 4, 14, 0),
  egg: p(143, 12.6, 0.7, 9.5, 0),
  protein: p(210, 24, 0, 12, 0),
  nut: p(595, 19, 21, 52, 7.5),
  seed: p(560, 18, 24, 48, 11),
  legume: p(340, 21.5, 62, 1.5, 15),
  produce: p(38, 1.5, 7.5, 0.2, 2.2),
  fruit: p(52, 0.6, 13.5, 0.2, 2.3),
  herb: p(35, 3.2, 5.5, 0.6, 3.2),
  spice: p(280, 10.5, 55, 6, 25),
  leaven: p(325, 40, 41, 7, 26),
  liquid: p(35, 1, 6.5, 0.5, 0),
  additive: p(320, 4, 68, 4, 2),
  other: p(120, 4, 20, 3, 2),
};

/** Estimate USDA SR Legacy per-100g nutrition for ingredients missing nutrition columns. */
export function estimateNutritionPer100g(ing: {
  id: string;
  nameEn: string;
  type?: string | null;
}): NutritionPanel {
  const normalized = `${normalizeIngredientPhrase(ing.nameEn)} ${ing.nameEn.toLowerCase()} ${ing.id.toLowerCase()}`;
  for (const [pattern, panel] of NUTRITION_RULES) {
    if (pattern.test(normalized)) {
      return { ...panel };
    }
  }
  const typeKey = (ing.type ?? "other").trim().toLowerCase();
  return { ...(FALLBACK_BY_TYPE[typeKey] ?? FALLBACK_BY_TYPE.other) };
}
