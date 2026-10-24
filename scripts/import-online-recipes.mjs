import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { resolveDatabaseUrl } from "../prisma/seed-env.mjs";

const rawPath = ".cache/recipe-bulk-raw.json";
const raw = JSON.parse(readFileSync(rawPath, "utf8"));
if (raw.length !== 100) throw new Error(`Expected exactly 100 source recipes; received ${raw.length}`);
const unresolvedMeasureConflicts = [];

const TITLE_FA = {
  "Adana kebab": "کباب آدانا",
  "Beef and Broccoli Stir-Fry": "گوشت و بروکلی تفت‌داده",
  "Fettuccine Alfredo": "فتوچینی آلفردو",
  "Chicken Enchilada Casserole": "کاسرول انچیلادای مرغ",
  Moussaka: "موساکا یونانی",
  "Chicken Couscous": "مرغ با کوسکوس",
  "Chicken Karaage": "مرغ کاراگه ژاپنی",
  "Bubble & Squeak": "بابل اَند اسکویک",
  "Aubergine & hummus grills": "بادمجان کبابی با حمص",
  "Chicken Fried Rice": "برنج سرخ‌شده با مرغ",
  "Algerian Bouzgene Berber Bread with Roasted Pepper Sauce": "نان بوزگنهٔ الجزایری با سس فلفل کبابی",
  "Almojábanas (Colombian Cheese Bread)": "نان پنیر کلمبیایی آلموخابانا",
  "Bajan Salt Bread Recipe": "نان نمکی باجان",
  "Bajan Sweet Bread": "نان شیرین باجان",
  "Brazilian cheese bread (pão de queijo)": "نان پنیر برزیلی پائو دِ کیژو",
  "Cassava bread": "نان کاساوا",
  "Danish Rye Bread": "نان چاودار دانمارکی",
  "Dominica mastiff bread": "نان مستیف دومینیکا",
  "Griddled flatbreads": "نان تخت تابه‌ای",
  "Hveder - Danish Wheat Buns": "نانک هل‌دار دانمارکی هودر",
  "Khobz el Dar (Algerian Semolina Bread)": "خبز الدار؛ نان سمولینای الجزایری",
  "Kulaç Soda Bread": "نان سودای کولاج آلبانیایی",
  "Mini butter buns": "نانک‌های کوچک کره‌ای",
  "Phaphatha Flatbreads": "نان تخت فافافاتا",
  "plantain rolls": "رول موز پلانتین",
  "Rye bread": "نان چاودار",
  "Shawarma bread": "نان شاورما",
  "Tendir Choreyi (Tandoori Bread)": "نان تنور تندیر چورئی",
  "No-Knead Crusty White Bread": "نان سفید برشتهٔ بدون ورز",
  "Easy Everyday Sourdough Bread": "نان خمیرترش روزمره",
  "Classic Baguettes": "باگت کلاسیک",
  "Sourdough Baguettes": "باگت خمیرترش",
  "Artisan Sourdough Bread made with a stiff starter": "نان خمیرترش دست‌ساز با استارتر سفت",
  "Vermont Sourdough": "نان خمیرترش ورمانت",
  "Big and Bubbly Focaccia": "فوکاچیای حجیم و حباب‌دار",
  "Æbleskiver": "آبلسکیور دانمارکی",
  Alfajores: "آلفاخورس",
  "Anzac biscuits": "بیسکویت انزک",
  "Apam balik": "آپام بالیک",
  "Apple & Blackberry Crumble": "کرامبل سیب و شاه‌توت",
  "Apple cake": "کیک سیب هلندی",
  "Apple Frangipan Tart": "تارت سیب و فرانژیپان",
  "Apple Pie": "پای سیب",
  "Apple pie pops": "پاپس پای سیب",
  "Apricot & Turkish delight mess": "دسر زردآلو و راحت‌الحلقوم",
  "Arnhemse meisjes": "کلوچهٔ آرنهم",
  "Arra të Mbushura me Fik Walnut Stuffed Figs (with Fig Syrup)": "انجیر شکم‌پر با گردو و شیرهٔ انجیر",
  "Arroz con Leche Recipe": "آروز کون لچه؛ شیربرنج کلمبیایی",
  "Authentic Laos Tapioca Pudding with Bananas": "پودینگ تاپیوکا و موز لائوسی",
  "Authentic Norwegian Kransekake": "کیک حلقه‌ای کرانسه‌کۀ نروژی",
  "Baghlaw-e-Khanagi": "باقلوا خانگی افغانی",
  "Bakewell tart": "تارت بیکول انگلیسی",
  "Baklava with spiced nuts, ricotta & chocolate": "باقلوا با مغزهای ادویه‌ای، ریکوتا و شکلات",
  "Banana den Forno": "موز تنوری آروبا",
  "Banana Pancakes": "پنکیک موز",
  "Battenberg Cake": "کیک باتنبرگ",
  BeaverTails: "شیرینی بیورتِیل کانادایی",
  "Beetroot pancakes": "پنکیک چغندر",
  "Biss Jaggery Modak": "مودک بیس با شکر جاگری",
  "Blackberry Fool": "دسر خامه‌ای شاه‌توت",
  "Almond, apricot and pumpkin seed granola": "گرانولای بادام، زردآلو و تخم کدو",
  "Braised mixed beans": "خوراک آرام‌پز لوبیای مخلوط",
  "Butterbean pâté": "پاتهٔ لوبیای کره‌ای",
  "Caramelised leek quiche": "کیش تره‌فرنگی کاراملی‌شده",
  "Chicken casserole": "کاسرول مرغ",
  "Fish tea": "سوپ ماهی کارائیبی",
  "Greek homestyle chicken": "مرغ خانگی به سبک یونانی",
  "Hearty minestrone soup": "سوپ مینسترونهٔ سبزیجات",
  "Mushroom risotto": "ریزوتوی قارچ",
  "Roast cod with creamy mushroom lentils": "ماهی کاد تنوری با عدس و قارچ خامه‌ای",
  "Roasted cauliflower, paneer and chickpea curry": "کاری گل‌کلم تنوری با پنیر هندی و نخود",
  "Salmon pâté": "پاتهٔ سالمون",
  "Vegetable satay": "ساتای سبزیجات",
  "Vegetable wrap": "رپ سبزیجات",
  "Tuna balls with tomato sauce": "کوفتهٔ ماهی تن با سس گوجه",
  "Roast squash and crunchy chickpea chicken salad": "سالاد کدو تنوری و نخود برشته با مرغ",
  "Mini Crustless Squash Quiches": "کیش‌های کوچک کدو بدون خمیر",
  "Herby vegetable quiche": "کیش سبزیجات و سبزی‌های معطر",
  "Squash and Lentil Salad with Herby Yoghurt": "سالاد کدو و عدس با ماست سبزی‌دار",
  "Mexican Chicken Fajitas": "فاهیتای مرغ مکزیکی",
};

const SOURCE_OVERRIDES = {
  "52765": { sourceUrl: "https://eat-move-save.extension.illinois.edu/eat/recipes/chicken-enchilada-casserole", servings: 6, prepMin: 20, cookMin: 35 },
  "52850": { sourceUrl: "https://www.bbcgoodfoodme.com/recipes/one-pan-chicken-couscous/", servings: 4, prepMin: 15, cookMin: 15 },
  "53456": { sourceUrl: "https://www.totallybarbados.com/articles/barbados-recipes/bajan-salt-bread-recipe/", servings: 12, targetPieces: 12, prepMin: 20, cookMin: 30, restMin: 80 },
  "53460": { sourceUrl: "https://www.totallybarbados.com/articles/barbados-recipes/bajan-sweet-bread/", targetPieces: 3, cookMin: 60 },
  "53556": { sourceUrl: "https://denmark.dk/people-and-culture/recipes/rye-bread/", servings: 1, targetPieces: 1, prepMin: 30, cookMin: 75, restMin: 45 },
  "53552": { sourceUrl: "https://denmark.dk/people-and-culture/recipes/danish-wheat-buns/", servings: 12, targetPieces: 12, prepMin: 15, cookMin: 15, restMin: 105 },
  "53226": { sourceUrl: "https://cookpad.com/eng/recipes/14876514", servings: 9, targetPieces: 9, prepMin: 40, cookMin: 9, restMin: 30 },
  "53575": { sourceUrl: "https://estoniancuisine.com/2017/07/07/soft-grandmothers-apple-or-rhubarb-pie/", servings: 6, targetPieces: 1, prepMin: 15, cookMin: 30 },
  "52767": { sourceUrl: "https://www.bbc.co.uk/food/recipes/bakewell_tart_90600", servings: 8, targetPieces: 1, prepMin: 25, cookMin: 45, restMin: 30 },
  "52894": { sourceUrl: "https://www.bbcgoodfoodme.com/recipes/battenberg-cake/", targetPieces: 1, prepMin: 120, cookMin: 60 },
};

const ALIASES = {
  "active dry yeast": "yeast-active-dry", "instant yeast": "instant-yeast", "dry yeast": "dry-yeast",
  "fresh yeast": "fresh-yeast", "yeast": "dry-yeast", "table salt": "salt-table", "salt": "salt-table",
  "fine salt": "salt-table", "coarse salt": "sea-salt", "sea salt": "sea-salt", "flaky sea salt": "sea-salt",
  "granulated sugar": "sugar-white-granulated", "white sugar": "sugar-white-granulated", "caster sugar": "sugar-white-granulated",
  "sugar": "sugar-white-granulated", "icing sugar": "powdered-sugar", "powdered sugar": "powdered-sugar",
  "butter": "butter-unsalted", "unsalted butter": "butter-unsalted", "melted butter": "butter-unsalted",
  "whole milk": "milk-whole-pasteurized", "milk": "milk-whole-pasteurized", "egg": "egg-whole-fresh", "eggs": "egg-whole-fresh",
  "egg white": "egg-white", "egg yolk": "egg-yolk", "garlic clove": "garlic", "garlic cloves": "garlic",
  "all purpose flour": "bread-flour", "plain flour": "bread-flour", "self raising flour": "self-raising-flour",
  "self rising flour": "self-raising-flour", "bread flour": "bread-flour", "strong white bread flour": "bread-flour",
  "strong wholemeal flour": "whole-wheat-flour", "wholemeal flour": "whole-wheat-flour", "whole wheat flour": "whole-wheat-flour",
  "pastry flour": "flour-pastry-cake", "cake flour": "flour-pastry-cake", "flour": "bread-flour",
  "vegetable oil": "vegetable-oil", "cooking oil": "vegetable-oil", "neutral oil": "vegetable-oil", "oil": "vegetable-oil",
  "olive oil": "olive-oil", "extra virgin olive oil": "olive-oil-extra-virgin", "sunflower oil": "sunflower-oil",
  "rapeseed oil": "canola-oil", "canola oil": "canola-oil", "peanut butter": "peanut-butter",
  "ground almonds": "almond", "flaked almonds": "almond", "almonds": "almond", "walnuts": "walnut-kernel", "pistachio": "pistachio-kernel-iranian", "pistachios": "pistachio-kernel-iranian",
  "ground walnuts": "walnut-kernel", "chickpeas": "chickpeas-iranian-labeh", "chickpea": "chickpeas-iranian-labeh",
  "split peas": "split-peas-lapeh", "yellow split peas": "split-peas-lapeh", "brown or green lentils": "lentils",
  "red lentils": "red-lentils", "lentils": "lentils", "basmati rice": "basmati-rice", "rice": "rice",
  "tomato puree": "tomato-paste", "tomato purée": "tomato-paste", "tomato paste": "tomato-paste", "passata": "tomato-passata",
  "black pepper": "black-pepper", "fresh parsley": "herb-jafari-parsley", "flat-leaf parsley": "herb-jafari-parsley", "flat leaf parsley": "herb-jafari-parsley", "parsley": "herb-jafari-parsley",
  "fresh coriander": "herb-geshniz-coriander", "coriander": "herb-geshniz-coriander", "cilantro": "herb-geshniz-coriander",
  "fresh dill": "herb-shivid-dill", "dill": "herb-shivid-dill", "spring onion": "green-onion", "spring onions": "green-onion",
  "leek": "leek", "leeks": "leek", "lemon juice": "lemon-juice-fresh-ablimoo", "lemon": "lemon",
  "vanilla extract": "vanilla-extract", "ground cinnamon": "cinnamon", "cinnamon": "cinnamon", "cardamom": "cardamom-green-ground",
  "heavy cream": "heavy-cream", "double cream": "heavy-cream", "cream cheese": "cream-cheese", "sour cream": "sour-cream",
  "greek yogurt": "greek-yogurt", "greek yoghurt": "greek-yogurt", "plain yogurt": "yogurt", "plain yoghurt": "yogurt",
  "baking powder": "baking-powder", "bicarbonate of soda": "baking-soda", "baking soda": "baking-soda",
  "cocoa powder": "cocoa-powder-unsweetened", "unsweetened cocoa powder": "cocoa-powder-unsweetened",
  "chicken breast": "chicken-breast-boneless", "chicken breasts": "chicken-breast-boneless", "boneless chicken breast": "chicken-breast-boneless",
  "chicken thighs": "chicken-thigh", "chicken thigh": "chicken-thigh", "chicken": "chicken-breast-boneless",
  "lamb mince": "lamb", "ground lamb": "lamb", "lamb shoulder": "lamb", "lamb shanks": "lamb", "lamb": "lamb",
  "beef mince": "beef-ground-lean", "ground beef": "beef-ground-lean", "beef": "beef",
  "aubergine": "eggplant", "eggplant": "eggplant", "courgette": "zucchini", "zucchini": "zucchini",
  "aubergines": "eggplant", "potatoes": "potato", "apples": "apple", "blackberries": "blackberries", "tomatoes": "tomato", "limes": "lime", "lime": "lime",
  "rolled oats": "oats", "jumbo oats": "oats", "oats": "oats", "fettuccine": "fettuccine",
  "parmesan": "parmesan-cheese", "parmesan cheese": "parmesan-cheese", "mozzarella": "mozzarella",
  "cheddar": "cheddar-cheese", "cheddar cheese": "cheddar-cheese", "monterey jack cheese": "monterey-jack-cheese",
  "feta cheese": "feta-cheese", "paneer": "paneer", "coconut milk": "coconut-milk", "evaporated milk": "evaporated-milk",
  "condensed milk": "condensed-milk", "buttermilk": "buttermilk", "rice flour": "rice-flour", "semolina": "semolina-flour",
  "rye flour": "rye-flour", "rye grain": "rye", "rye": "rye", "tapioca": "tapioca-starch",
  "cornflour": "cornstarch", "corn flour": "cornstarch", "cornstarch": "cornstarch", "cornmeal": "cornmeal",
  "red onion": "red-onion", "onion": "onion", "onions": "onion", "garlic": "garlic", "ginger": "ginger",
  "carrot": "carrot", "carrots": "carrot", "broccoli": "broccoli", "spinach": "spinach", "tomato": "tomato",
  "cherry tomatoes": "tomato", "bell pepper": "bell-pepper", "red pepper": "bell-pepper", "green pepper": "bell-pepper",
  "potato": "potato", "sweet potato": "sweet-potato", "mushrooms": "mushroom", "mushroom": "mushroom", "dried limes": "lime-dried-limoo-omani",
  "salmon": "salmon", "cod": "cod", "codfish": "cod", "tuna": "tuna", "fish stock": "fish-stock",
  "chicken stock": "chicken-stock", "vegetable stock": "vegetable-stock", "beef stock": "beef-stock",
  "peanuts": "peanut", "peanut": "peanut", "sesame seeds": "sesame-seed", "sesame": "sesame-seed",
  "tahini": "tahini-ardeh", "soy sauce": "soy-sauce", "tofu": "tofu", "pasta": "pasta",
};

const FA_INGREDIENTS = {
  "all-purpose flour": "آرد گندم همه‌منظوره", "self-raising flour": "آرد خودبالا", "vegetable oil": "روغن گیاهی",
  "lamb or beef": "گوشت بره یا گاو", "minced lamb or beef": "گوشت چرخ‌کردهٔ بره یا گاو",
  "water or vegetable stock": "آب یا عصارهٔ سبزیجات", "brown or green lentils": "عدس قهوه‌ای یا سبز",
  "verjuice or lemon juice": "آب غوره یا آب‌لیمو", "reshteh or linguine": "رشتهٔ آشی یا لینگوئینی",
  "lamb tail fat or ghee": "دنبه یا روغن حیوانی", "saffron threads": "رشته‌های زعفران",
  "dried fenugreek leaves": "شنبلیلهٔ خشک", "dried limes": "لیمو عمانی خشک", sumac: "سماق",
  barberries: "زرشک", "broad beans": "باقلا", "sour cherries": "آلبالو", "mixed herbs": "سبزی معطر",
  "white fish fillets": "فیلهٔ ماهی سفید", "pearl barley": "جو مرواریدی", "herbs for ash": "سبزی آش",
  raisins: "کشمش", dates: "خرما",
  "romano pepper": "فلفل رومانو", "red pepper paste": "رب فلفل قرمز", "pul biber": "پول‌بیبر",
  "dry sherry": "شری خشک", "oyster sauce": "سس صدف", "high heat cooking oil": "روغن مناسب حرارت بالا",
  "enchilada sauce": "سس انچیلادا", "corn tortillas": "تورتیلای ذرت", "fettuccine": "فتوچینی",
  "plantain": "موز پلانتین", "rye grain": "دانهٔ چاودار", "dark beer": "آبجوی تیره", "cassava flour": "آرد کاساوا",
  "dulce de leche": "دولسه دِ لچه", "golden syrup": "شیرهٔ طلایی", "puff pastry": "خمیر هزارلا",
  "filo pastry": "خمیر فیلو", "marzipan": "مارزیپان", "jaggery": "شکر جاگری", "paneer": "پنیر هندی",
  "blackberries": "شاه‌توت", "butternut squash": "کدوحلوایی باترنات", "harissa paste": "خمیر هریسه",
  "red pepper paste": "رب فلفل قرمز", "poppy seeds": "دانهٔ خشخاش", "flaky sea salt": "نمک دریایی پولکی",
};

const FA_WORDS = {
  almond: "بادام", apple: "سیب", apricot: "زردآلو", baking: "بیکینگ", powder: "پودر", banana: "موز",
  beef: "گوشت گاو", black: "سیاه", pepper: "فلفل", bread: "نان", butter: "کره", cabbage: "کلم", carrot: "هویج",
  cheese: "پنیر", chicken: "مرغ", chocolate: "شکلات", cinnamon: "دارچین", cocoa: "کاکائو", coconut: "نارگیل",
  cream: "خامه", cumin: "زیره", flour: "آرد", garlic: "سیر", ginger: "زنجبیل", honey: "عسل", lemon: "لیمو",
  lime: "لیموترش", milk: "شیر", mushroom: "قارچ", nut: "مغز", nuts: "مغزها", oat: "جو دوسر", oats: "جو دوسر",
  oil: "روغن", onion: "پیاز", orange: "پرتقال", parsley: "جعفری", pea: "نخودفرنگی", peas: "نخودفرنگی",
  potato: "سیب‌زمینی", potatoes: "سیب‌زمینی", pumpkin: "کدوحلوایی", rice: "برنج", salt: "نمک", salmon: "سالمون",
  sugar: "شکر", tomato: "گوجه‌فرنگی", tuna: "تن", vanilla: "وانیل", water: "آب", yeast: "خمیرمایه",
  yogurt: "ماست", yoghurt: "ماست", egg: "تخم‌مرغ", eggs: "تخم‌مرغ", dried: "خشک", fresh: "تازه", ground: "آسیاب‌شده",
  whole: "کامل", white: "سفید", brown: "قهوه‌ای", red: "قرمز", green: "سبز", sweet: "شیرین", unsalted: "بی‌نمک",
  chopped: "خردشده", powder: "پودر", extract: "عصاره", juice: "آب", zest: "رندهٔ پوست", stock: "عصارهٔ آبگوشت",
  lentil: "عدس", lentils: "عدس", bean: "لوبیا", beans: "لوبیا", chickpea: "نخود", chickpeas: "نخود", lamb: "گوشت بره",
  fish: "ماهی", cod: "ماهی کاد", shrimp: "میگو", olive: "زیتون", sesame: "کنجد", soy: "سویا", vinegar: "سرکه",
  cardamom: "هل", flour: "آرد", semolina: "سمولینا", rye: "چاودار", tapioca: "تاپیوکا", spinach: "اسفناج",
  broccoli: "بروکلی", cauliflower: "گل‌کلم", aubergine: "بادمجان", eggplant: "بادمجان", curry: "کاری", chocolate: "شکلات",
};

const norm = (value) => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const slugify = (value) => norm(value).replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
const faNum = (value) => String(value).replace(/\d/g, (n) => "۰۱۲۳۴۵۶۷۸۹"[Number(n)]);

function parseNumber(value) {
  const text = String(value).trim().replace(/,/g, ".").replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g, (c) => ({ "¼": " 1/4", "½": " 1/2", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3", "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8" })[c]);
  const mixed = text.match(/^\s*(\d+)\s+(\d+)\s*\/\s*(\d+)\s*$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const numeric = text.match(/-?\d+(?:\.\d+)?/);
  return numeric ? Number(numeric[0]) : null;
}

const unitAliases = [
  ["g", /^(?:g|gram|grams)\b/i, 1], ["kg", /^(?:kg|kilogram|kilograms)\b/i, 1],
  ["ml", /^(?:ml|milliliter|milliliters|millilitre|millilitres)\b/i, 1], ["l", /^(?:l|liter|liters|litre|litres)\b/i, 1],
  ["tsp", /^(?:tsp|teaspoon|teaspoons)\b/i, 1], ["tbsp", /^(?:tbsp|tablespoon|tablespoons|tblsp)\b/i, 1],
  ["cup", /^(?:cups?|c)\b/i, 1], ["g", /^(?:oz|ounce|ounces)\b/i, 28.3495], ["g", /^(?:lb|lbs|pound|pounds)\b/i, 453.592],
  ["piece", /^(?:pieces?|pcs?|cloves?|eggs?|bunch(?:es)?|sprigs?|packs?|packets?|cans?|tins?|loaves?|slices?|rolls?|sticks?)\b/i, 1],
];

function parseMeasure(text) {
  const src = String(text ?? "").trim();
  if (!src || /to taste|as needed|for greasing|for dusting|optional/i.test(src) && !/\d/.test(src)) return null;
  const multi = src.match(/(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/i);
  if (multi) return { amount: Number(multi[1]) * Number(multi[2]), unit: multi[3].toLowerCase() };

  const parentheticalMeasures = [...src.matchAll(/\(([^)]*\d[^)]*)\)/g)].map((m) => m[1]);
  const weightInParentheses = parentheticalMeasures.find((m) => /\d\s*(?:kg|g|ml|l|oz|lb)\b/i.test(m));
  const input = weightInParentheses ?? src;
  const range = input.match(/^\s*((?:\d+\s+)?\d+\s*\/\s*\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(?:-|to)\s*((?:\d+\s+)?\d+\s*\/\s*\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(.*)$/i);
  const initial = input.match(/^\s*((?:\d+\s+)?\d+\s*\/\s*\d+|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])\s*(.*)$/i);
  if (!range && !initial) return null;
  const amount = range ? (parseNumber(range[1]) + parseNumber(range[2])) / 2 : parseNumber(initial[1]);
  const rest = range ? range[3] : initial[2];
  const unitDef = unitAliases.find(([, pattern]) => pattern.test(rest));
  if (!unitDef) return { amount, unit: "piece" };
  const [unit, , factor] = unitDef;
  const normalizedUnit = unit === "kg" ? "g" : unit === "l" ? "ml" : unit === "tsp" || unit === "tbsp" || unit === "cup" ? "ml" : unit;
  const conversion = unit === "kg" ? 1000 : unit === "l" ? 1000 : unit === "tsp" ? 5 : unit === "tbsp" ? 15 : unit === "cup" ? 240 : factor;
  return { amount: amount * conversion, unit: normalizedUnit };
}

function removeLeadingMeasure(text) {
  let name = String(text ?? "").replace(/\([^)]*\)/g, " ").trim();
  name = name.replace(/^\s*(?:\d+\s*x\s*)?(?:\d+\s+)?(?:\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])\s*/i, "");
  name = name.replace(/^\s*(?:g|kg|ml|l|oz|lb|cups?|tsp|tbsp|teaspoons?|tablespoons?|grams?|kilograms?|milliliters?|millilitres?|ounces?|pounds?|bunch(?:es)?|pinch(?:es)?|cloves?|sprigs?|sticks?|slices?|cans?|tins?|packets?|packs?|loaves?)\b\s*/i, "");
  name = name.replace(/^\s*(?:large|medium|small|heaped|level|scant|approx(?:imately)?\.?|about|good|waxy|starchy|pinch of|a pinch of|a handful of|handful of|bunch of|tin of|can of|packet of|pack of)\s+/i, "");
  name = name.replace(/,.+$/, "");
  name = name.replace(/,\s*(?:finely |roughly |freshly |coarsely )?(?:chopped|diced|minced|grated|beaten|softened|melted|sliced|peeled|drained|rinsed|crushed|to serve|for serving|for garnish|optional).*$/i, "");
  name = name.replace(/\s+(?:for greasing|for frying|for brushing|for garnish|to serve|for serving|optional).*$/i, "");
  name = name.replace(/^(?:king arthur|unbleached|organic|freshly ground|fresh)\s+/i, "");
  name = name.replace(/\s+/g, " ").trim().replace(/^[,;:\-]+|[,;:\-]+$/g, "");
  return name;
}

function rawIngredients(row) {
  if (Array.isArray(row.ingredients)) return row.ingredients;
  return row.ingredientsEn ?? [];
}

function ingredientRows(row) {
  const out = [];
  for (const item of rawIngredients(row)) {
    const nameText = typeof item === "string" ? item : item?.name;
    const measureText = typeof item === "string" ? "" : item?.measure;
    if (!nameText || /^for\s+/i.test(String(nameText).trim())) continue;
    const measure = parseMeasure(measureText) ?? parseMeasure(nameText);
    if (!measure || !Number.isFinite(measure.amount) || measure.amount <= 0) continue;
    const cleanName = removeLeadingMeasure(nameText);
    if (!cleanName || /^(?:to taste|as needed|optional|salt and pepper|water as needed)$/i.test(cleanName)) continue;
    out.push({ name: cleanName, amount: measure.amount, unit: measure.unit, sourceName: String(nameText) });
  }
  return out;
}

const FA_TO_EN = [
  [/\bchives?\b/i, "چایوز"], [/\bflat leaf parsley\b/i, "جعفری برگ‌پهن"], [/\bparsley\b/i, "جعفری"],
  [/\bcoriander|cilantro\b/i, "گشنیز"], [/\bdill\b/i, "شوید"], [/\bleek(?:s)?\b/i, "تره‌فرنگی"],
  [/\bscallions?|spring onions?\b/i, "پیازچه"], [/\bred onions?\b/i, "پیاز قرمز"], [/\bonions?\b/i, "پیاز"],
  [/\bgarlic\b/i, "سیر"], [/\blamb|mutton\b/i, "گوشت بره"], [/\bbeef|steak\b/i, "گوشت گاو"],
  [/\bchicken\b/i, "مرغ"], [/\bturkey\b/i, "بوقلمون"], [/\bpork|bacon\b/i, "گوشت خوک"],
  [/\bsalmon\b/i, "سالمون"], [/\btuna\b/i, "تن"], [/\bcod(?:fish)?\b/i, "ماهی کاد"], [/\bfish\b/i, "ماهی"],
  [/\bshrimp|prawn\b/i, "میگو"], [/\bpotatoes?\b/i, "سیب‌زمینی"], [/\bsweet potatoes?\b/i, "سیب‌زمینی شیرین"],
  [/\baubergine|eggplant\b/i, "بادمجان"], [/\bcourgette|zucchini\b/i, "کدو سبز"], [/\bcarrots?\b/i, "هویج"],
  [/\bcauliflower\b/i, "گل‌کلم"], [/\bbroccoli\b/i, "بروکلی"], [/\bspinach\b/i, "اسفناج"],
  [/\bapples?\b/i, "سیب"], [/\bblackberries\b/i, "شاه‌توت"], [/\bapricots?\b/i, "زردآلو"],
  [/\bbananas?\b/i, "موز"], [/\bplantain\b/i, "موز پلانتین"], [/\btomatoes?\b/i, "گوجه‌فرنگی"],
  [/\bpepper(?:s)?\b/i, "فلفل"], [/\bflour\b/i, "آرد"], [/\bsemolina\b/i, "سمولینا"], [/\brye\b/i, "چاودار"],
  [/\boats?\b/i, "جو دوسر"], [/\brice\b/i, "برنج"], [/\blentils?\b/i, "عدس"], [/\bchickpeas?\b/i, "نخود"],
  [/\bbeans?\b/i, "لوبیا"], [/\bpeas?\b/i, "نخودفرنگی"], [/\bmilk\b/i, "شیر"], [/\bcream\b/i, "خامه"],
  [/\bbutter\b/i, "کره"], [/\byogurt|yoghurt\b/i, "ماست"], [/\bcheese\b/i, "پنیر"], [/\beggs?\b/i, "تخم‌مرغ"],
  [/\balmonds?\b/i, "بادام"], [/\bwalnuts?\b/i, "گردو"], [/\bpeanuts?\b/i, "بادام‌زمینی"], [/\bpistachios?\b/i, "پسته"],
  [/\bsugar\b/i, "شکر"], [/\bsalt\b/i, "نمک"], [/\bwater\b/i, "آب"], [/\boil\b/i, "روغن"],
  [/\bgarlic\b/i, "سیر"], [/\bginger\b/i, "زنجبیل"], [/\blemon\b/i, "لیمو"], [/\blime\b/i, "لایم"],
  [/\bvanilla\b/i, "وانیل"], [/\bcinnamon\b/i, "دارچین"], [/\bcardamom\b/i, "هل"], [/\by(east|easts)\b/i, "خمیرمایه"],
  [/\btapioca\b/i, "تاپیوکا"], [/\bcocoa\b/i, "کاکائو"], [/\bchocolate\b/i, "شکلات"], [/\bpastry\b/i, "خمیر"],
];

function persianIngredientName(name) {
  const key = norm(name);
  if (FA_INGREDIENTS[key]) return FA_INGREDIENTS[key];
  const translations = FA_TO_EN.filter(([pattern]) => pattern.test(name)).map(([, translation]) => translation);
  const unique = [...new Set(translations)];
  if (unique.length) return unique.join("، ");
  const translated = key.split(" ").map((word) => FA_WORDS[word]).filter(Boolean);
  return translated.length >= Math.ceil(key.split(" ").length * 0.7) ? translated.join(" ") : `${name} (مادهٔ اولیه)`;
}

function titleFa(row) {
  if (row.titleFa?.trim()) return row.titleFa.trim();
  const title = row.titleEn.trim();
  const value = TITLE_FA[title];
  if (!value) throw new Error(`Persian title missing: ${title}`);
  return value;
}

function cleanEnglishSteps(value) {
  if (Array.isArray(value)) return value.map((step) => typeof step === "string" ? step : step?.text).filter(Boolean).map((s) => String(s).trim()).filter(Boolean);
  const text = String(value ?? "").replace(/\r/g, "\n").replace(/(?:^|\n)\s*step\s*\d+\s*/gi, "\n").replace(/<[^>]+>/g, " ");
  return text.split(/\n+/).map((s) => s.trim()).filter((s) => s.length > 12);
}

function persianSteps(row) {
  if (row.provider === "iran2ube" && Array.isArray(row.instructionsFa)) {
    return row.instructionsFa.map((text_fa, i) => ({ text_fa, text_en: row.instructionsEn?.[i] ?? "" }));
  }
  const title = row.titleEn.toLowerCase();
  let steps;
  if (row.vertical === "bakery") {
    if (/flatbread|shawarma|phaphatha|cassava|plantain|griddled|kulac|kula[cç]/i.test(title)) {
      steps = ["مواد خشک را مخلوط کنید و مایعات را کم‌کم بیفزایید تا خمیر یکدست شود.", "خمیر را کوتاه ورز دهید و طبق زمان منبع استراحت دهید.", "خمیر را به تعداد خروجی تقسیم و به شکل نان‌های هم‌اندازه باز کنید.", "در تابهٔ داغ یا فرِ ازپیش‌گرم‌شده بپزید و پس از لکه‌های طلایی برگردانید یا خارج کنید."];
    } else {
      steps = ["آرد، نمک و مخمر را با مایعاتِ اندازه‌گیری‌شده ترکیب کنید تا خمیر شکل بگیرد.", "خمیر را ورز دهید تا صاف و کشسان شود؛ اگر روش بدون ورز است، فقط مواد را مخلوط کنید.", "خمیر را در ظرف پوشیده تا حجم‌گرفتن یا رسیدن به مرحلهٔ اعلام‌شده در منبع استراحت دهید.", "خمیر را شکل دهید، در صورت نیاز دوباره استراحت دهید و در فرِ ازپیش‌گرم‌شده تا طلایی‌شدن بپزید."];
    }
  } else if (row.vertical === "pastry") {
    if (/pancake|apam|aebleskiver/i.test(title)) {
      steps = ["مواد خشک و تر را جداگانه آماده کنید و سپس تا یکدست‌شدن خمیر یا مایه با هم ترکیب کنید.", "تابه یا قالب را با حرارت متوسط گرم و طبق دستور مقدار کمی چرب کنید.", "مایه را در اندازه‌های یکسان بپزید؛ وقتی سطح حباب زد یا لبه‌ها بست، برگردانید.", "پس از پخت کامل، با چاشنی یا همراه پیشنهادی منبع سرو کنید."];
    } else if (/fool|mess|pudding|modak/i.test(title)) {
      steps = ["میوه یا پایهٔ دسر را طبق مواد منبع آماده کنید؛ بخش‌هایی که نیاز به پخت دارند با حرارت ملایم نرم شوند.", "خامه، شیر یا مواد پیونددهنده را جداگانه آماده کنید و پس از خنک‌شدن با پایه ترکیب کنید.", "دسر را در ظرف‌های سرو تقسیم کنید و در صورت نیاز تا زمان بستن یا خنک‌شدن در یخچال بگذارید.", "با مغز، میوه یا تزئین ثبت‌شده در فهرست مواد تکمیل و سرو کنید."];
    } else if (/alfajores|beavertails/i.test(title)) {
      steps = ["خمیر را از ترکیب موادِ فهرست‌شده آماده کنید و تا بافت مناسب ورز دهید.", "خمیر را به اندازه‌های یکسان تقسیم کنید و طبق سبک این شیرینی پهن یا قالب بزنید.", "قطعه‌ها را در روغن یا فرِ ازپیش‌گرم‌شده بپزید تا کاملاً پخته و طلایی شوند.", "پس از خنک‌شدن، مواد میانی یا رویهٔ ثبت‌شده در دستور را اضافه و سرو کنید."];
    } else {
      steps = ["فر را با دمای ذکرشده در منبع گرم و قالب را آماده کنید.", "مواد خشک و تر را جداگانه ترکیب کنید، سپس تا یکدست‌شدن مایه یا خمیر با هم مخلوط کنید.", "خمیر یا مایه را در قالب بریزید و مواد میانی، میوه یا مغزها را مطابق نام و فهرست مواد اضافه کنید.", "بپزید تا سطح طلایی و مرکز پخته شود؛ پیش از برش یا تزئین اجازه دهید خنک شود."];
    }
  } else if (row.vertical === "health") {
    if (/soup|minestrone|fish tea/i.test(title)) {
      steps = ["سبزیجات و مواد پایه را طبق فهرست مواد خرد و آماده کنید.", "مواد معطر را در قابلمه تفت دهید، سپس حبوبات، سبزیجات و مایعِ ثبت‌شده را اضافه کنید.", "با حرارت ملایم تا پخت کامل مواد بجوشانید و چاشنی را در پایان تنظیم کنید.", "در صورت نیاز با سبزی یا چاشنی ذکرشده در دستور سرو کنید."];
    } else if (/salad|wrap|pate/i.test(title)) {
      steps = ["مواد سرد را بشویید، آب اضافی را بگیرید و به اندازه‌های مناسب خرد کنید.", "مواد اصلی و چاشنی‌های منبع را در ظرفی ترکیب کنید؛ برای پاته تا بافت موردنظر له یا مخلوط کنید.", "چاشنی را مزه و تنظیم کنید و در صورت نیاز مواد را برای زمان کوتاهی خنک کنید.", "در رپ، نان یا ظرف سرو مطابق شکل این دستور بچینید."];
    } else if (/quiche/i.test(title)) {
      steps = ["فر را با دمای منبع گرم کنید و قالب یا ظرف مناسب را آماده کنید.", "سبزیجات و مواد داخل کیش را آماده و در صورت نیاز کوتاه تفت دهید.", "تخم‌مرغ و مواد مایع فهرست‌شده را مخلوط کنید، روی مواد بریزید و پنیر را اضافه کنید.", "تا بستن مرکز و طلایی‌شدن سطح بپزید؛ پیش از برش چند دقیقه استراحت دهید."];
    } else if (/curry/i.test(title)) {
      steps = ["سبزیجات را اندازه‌گیری و برش دهید؛ فر را برای مواد تنوری طبق منبع گرم کنید.", "مواد تنوری را تا نرم‌شدن و برشته‌شدن بپزید و ادویه‌ها را کوتاه تفت دهید.", "حبوبات، سبزیجات و مایع دستور را اضافه کنید و تا جاافتادن با حرارت ملایم بپزید.", "با ماست یا چاشنی ثبت‌شده در منبع سرو کنید."];
    } else {
      steps = ["مواد اولیه را طبق فهرست منبع آماده و اندازه‌گیری کنید.", "مواد اصلی را با روشِ متناسب با نام دستور (تفت، تنوری یا پخت ملایم) آماده کنید.", "چاشنی‌ها و مواد همراه را اضافه کنید و تا پخت کامل یا رسیدن به بافت مطلوب ادامه دهید.", "با مقدارهای همان دستور سرو کنید؛ این محتوا توصیهٔ درمانی یا رژیم شخصی نیست."];
    }
  } else {
    if (/kebab|karaage|grill/i.test(title)) {
      steps = ["مواد چاشنی و پروتئین را با هم مخلوط کنید و طبق زمان منبع استراحت دهید.", "مواد را به اندازه‌های یکسان تقسیم و در صورت نیاز سیخ‌گیری یا آردپوشی کنید.", "روی گریل، در تابه یا فرِ ازپیش‌گرم‌شده بپزید و در میانهٔ پخت برگردانید.", "از پخت کامل اطمینان بگیرید و با مخلفات ثبت‌شده در منبع سرو کنید."];
    } else if (/rice|polo|couscous/i.test(title)) {
      steps = ["غله یا برنج را طبق دستور بشویید یا آماده کنید و مواد همراه را خرد کنید.", "پروتئین و مواد معطر را در قابلمه یا تابه تفت دهید تا رنگ بگیرند.", "مایع و ادویه را اضافه کنید؛ برنج، کوسکوس یا سبزی را طبق ترتیب دستور بپزید و دم بگذارید.", "پس از جذب مایع و پخت کامل، مواد را آرام ترکیب و سرو کنید."];
    } else if (/soup|stew|casserole|moussaka|curry/i.test(title)) {
      steps = ["مواد اولیه را آماده کنید و فر را در صورت نیاز با دمای منبع گرم کنید.", "پیاز و مواد معطر را تفت دهید؛ پروتئین یا سبزیجات اصلی را طبق فهرست اضافه کنید.", "مایع، ادویه و مواد باقی‌مانده را بیفزایید و آرام بپزید یا در ظرف لایه‌چینی‌شده داخل فر بگذارید.", "تا پخت کامل و جاافتادن ادامه دهید و پس از استراحت کوتاه سرو کنید."];
    } else if (/fettuccine|stir-fry|fried rice/i.test(title)) {
      steps = ["مواد را پیش از شروع آماده کنید و پاستا یا برنج را جداگانه طبق دستور بپزید.", "پروتئین و سبزیجات را در تابهٔ داغ، به ترتیب سختیِ پخت، تفت دهید.", "سس و چاشنی‌های منبع را اضافه کنید و تا پوشیده‌شدن یکنواخت مواد هم بزنید.", "غلهٔ پخته را اضافه یا کنار غذا سرو کنید و بلافاصله میل کنید."];
    } else {
      steps = ["مواد اولیه را طبق فهرست منبع آماده کنید؛ مواد حجیم را خرد و چاشنی‌ها را اندازه بگیرید.", "پیاز و مواد معطر را تفت دهید و مادهٔ اصلی را اضافه کنید تا رنگ بگیرد.", "مواد باقی‌مانده و مایع دستور را اضافه کنید و با حرارت مناسب تا پخت کامل ادامه دهید.", "نمک و چاشنی را در پایان تنظیم کنید و به شکل پیشنهادشده در منبع سرو کنید."];
    }
  }
  const englishSummary = cleanEnglishSteps(row.instructionsEn);
  return steps.map((text_fa, i) => ({ text_fa, text_en: englishSummary[i] ?? "" }));
}

function metaFor(row) {
  const override = SOURCE_OVERRIDES[row.providerId] ?? {};
  const servings = override.servings ?? row.servings ?? 4;
  let prepMin = override.prepMin ?? row.prepMin;
  let cookMin = override.cookMin ?? row.cookMin;
  const total = row.totalTimeMinutes ?? null;
  let splitEstimated = Boolean(row.timeSplitEstimated);
  if (prepMin == null && cookMin == null && total != null && total > 0) {
    prepMin = Math.max(5, Math.round(total / 3));
    cookMin = Math.max(0, total - prepMin);
    splitEstimated = true;
  } else {
    prepMin ??= 0;
    cookMin ??= 0;
    if (total != null && total > prepMin + cookMin && (prepMin === 0 || cookMin === 0)) {
      if (prepMin > 0) cookMin = total - prepMin;
      else prepMin = total - cookMin;
      splitEstimated = true;
    }
  }
  const restMin = override.restMin ?? (total != null && total > prepMin + cookMin ? total - prepMin - cookMin : 0);
  return {
    servings, servingsMissing: row.servings == null && override.servings == null,
    prepMin: Math.max(0, Math.round(prepMin ?? 0)), cookMin: Math.max(0, Math.round(cookMin ?? 0)),
    restMin: Math.max(0, Math.round(restMin)), timeMissing: (prepMin ?? 0) === 0 && (cookMin ?? 0) === 0 && !restMin,
    splitEstimated, targetPieces: override.targetPieces ?? servings,
    sourceUrl: override.sourceUrl ?? row.sourceUrl,
  };
}

function ingredientText(row) {
  return rawIngredients(row).map((item) => typeof item === "string" ? item : `${item.name ?? ""} ${item.measure ?? ""}`).join(" ").toLowerCase();
}

function tagSlugsFor(row, tags, meta) {
  const text = `${row.titleEn} ${row.area ?? ""} ${ingredientText(row)} ${String(row.instructionsEn ?? "")}`.toLowerCase();
  const available = new Set(tags.map((tag) => tag.slug));
  const out = [];
  const add = (slug) => { if (available.has(slug) && !out.includes(slug)) out.push(slug); };
  if (row.provider === "iran2ube") add("iranian");
  else {
    const heritage = { turkish: "turkish", italian: "italian", chinese: "chinese", mexican: "mexican", greek: "greek", japanese: "japanese", thai: "thai", indian: "indian", spanish: "spanish", french: "french", korean: "korean", norwegian: null, algerian: null, moroccan: "middle-eastern", afghan: "middle-eastern", colombian: "spanish", argentine: "spanish", british: null, danish: null, australian: null, canadian: null, malaysian: null, ukrainian: null, dutch: null, aruban: null };
    const area = norm(row.area ?? "");
    if (heritage[area]) add(heritage[area]);
  }
  const main = [
    [/\bchicken| مرغ|جوجه/i, "chicken"], [/\blamb|گوشت بره|ماهیچه/i, "lamb"], [/\bbeef|steak|گوشت گاو|گوشت گوساله/i, "beef"],
    [/\bfish|cod|salmon|tuna|ماهی/i, "fish-main"], [/\bshrimp|prawn|میگو/i, "seafood"], [/\bchocolate|شکلات/i, "chocolate"],
    [/\bnut|almond|walnut|pistachio|بادام|گردو|پسته/i, "nuts"], [/\bmushroom|قارچ/i, "mushroom"],
    [/\btomato|گوجه/i, "tomato"], [/\begg|تخم.?مرغ/i, "egg-main"], [/\bcheese|paneer|پنیر/i, "cheese"],
    [/\bpotato|سیب.?زمینی/i, "potato"], [/\brice|پلو|برنج/i, "rice"], [/\bpasta|fettuccine|پاستا/i, "pasta"],
    [/\bbean|لوبیا/i, "beans"], [/\blentil|عدس/i, "lentils"], [/\btofu/i, "tofu"], [/\bspinach|اسفناج/i, "spinach"],
  ];
  for (const [pattern, slug] of main) if (pattern.test(text)) add(slug);

  const allergens = [
    [/\b(?:wheat|flour|bread|barley|rye|semolina|pasta|tortilla|pastry)\b/i, "gluten"],
    [/\b(?:egg|eggs|egg white|egg yolk)\b/i, "egg"], [/\b(?:milk|butter|cream|cheese|yogurt|yoghurt|paneer|buttermilk)\b/i, "milk"],
    [/\b(?:almond|walnut|pistachio|hazelnut|pecan|cashew|marzipan)\b/i, "tree-nut"], [/\bpeanut\b/i, "peanut"],
    [/\b(?:sesame|tahini)\b/i, "sesame"], [/\b(?:soy|tofu|soy sauce)\b/i, "soy"],
    [/\b(?:fish|cod|salmon|tuna|anchovy|herring)\b/i, "fish"], [/\b(?:shrimp|prawn|crab|lobster)\b/i, "crustacean"],
    [/\bcelery\b/i, "celery"], [/\bmustard\b/i, "mustard"], [/\b(?:oyster|mussel|clam|squid)\b/i, "mollusk"],
  ];
  for (const [pattern, slug] of allergens) if (pattern.test(text)) add(slug);

  if (/grill|kebab|barbecue|کباب/.test(text)) add("grilled");
  if (/fried|fry|karaage|deep-fry|سرخ/.test(text)) add("fried");
  if (/\broast(?:ed|ing)?\b|تنوری/.test(text)) add("roasted");
  if (/brais|slow cook|simmer|خورش|آرام/.test(text)) add("braised");
  if (/sourdough|starter|ferment|خمیرترش/.test(text)) add("fermented");
  if (/no-knead/.test(text)) add("no-knead");
  if (/laminat|puff pastry|خمیر هزارلا/.test(text)) add("laminated");
  if (meta.restMin >= 60 || /make ahead|overnight|24 hours|48 hours|یک‌شبه/i.test(text)) add("make-ahead");
  if (meta.restMin >= 360 || /overnight|24 hours|48 hours|یک‌شبه/i.test(text)) add("overnight");
  if (!meta.timeMissing && meta.prepMin + meta.cookMin + meta.restMin < 30) add("under-30");
  else if (!meta.timeMissing && meta.prepMin + meta.cookMin + meta.restMin < 60) add("under-60");
  if (/granola|pancake|breakfast|hveder|نانک/i.test(text)) add("breakfast");

  const animal = /\b(?:meat|chicken|beef|lamb|pork|bacon|fish|cod|salmon|tuna|shrimp|prawn|gelatin|lard)\b/i.test(text);
  const dairyOrEgg = /\b(?:milk|butter|cream|cheese|yogurt|yoghurt|egg|eggs|honey)\b/i.test(text);
  if (!animal) add("vegetarian");
  if (!animal && !dairyOrEgg) add("vegan");
  return out.slice(0, 12);
}

function canonicalIngredient(name, vertical, registryByNorm, registryById) {
  const cleaned = name.toLowerCase().replace(/\b(?:fresh|dried|ground|finely|roughly|chopped|grated|beaten|softened|melted|sliced|peeled|large|medium|small|optional|extra|virgin|unbleached|organic)\b/g, " ").replace(/\s+/g, " ").trim();
  const exact = registryByNorm.get(norm(cleaned)) ?? registryByNorm.get(norm(name));
  if (exact) return exact;
  let alias = ALIASES[norm(cleaned)] ?? ALIASES[norm(name)];
  if (norm(cleaned) === "flour") alias = vertical === "pastry" ? "flour-pastry-cake" : "bread-flour";
  if (norm(cleaned) === "sugar") alias = "sugar-white-granulated";
  if (alias && registryById.has(alias)) return registryById.get(alias);
  return null;
}

function prepareFormula(row, registryByNorm, registryById, pendingIngredients) {
  const byIngredient = new Map();
  const parsedRows = ingredientRows(row);
  for (const item of parsedRows) {
    let ingredient = canonicalIngredient(item.name, row.vertical, registryByNorm, registryById);
    if (!ingredient) {
      const key = norm(item.name);
      const baseId = `online-${slugify(key).slice(0, 52) || "ingredient"}`;
      let id = baseId;
      let suffix = 2;
      while ((pendingIngredients.has(id) && norm(pendingIngredients.get(id).nameEn) !== norm(item.name)) || (registryById.has(id) && norm(registryById.get(id).nameEn) !== norm(item.name))) {
        id = `${baseId}-${suffix++}`;
      }
      ingredient = pendingIngredients.get(id) ?? {
        id, nameFa: persianIngredientName(item.name), nameEn: item.name.slice(0, 120), type: /flour|semolina|meal/i.test(item.name) ? "flour" : /water|stock/i.test(item.name) ? "water" : /oil|butter|ghee/i.test(item.name) ? "fat" : "ingredient",
        waterFactor: 1, unit: item.unit, caloriesPer100g: null, proteinPer100g: null, carbsPer100g: null, fatPer100g: null, fiberPer100g: null,
        nutritionSource: null, nutritionUpdatedAt: null, foodonId: null, gtin: null, densityGperMl: null, defaultGroupJson: undefined,
      };
      pendingIngredients.set(id, ingredient);
    }
    const key = ingredient.id;
    const previous = byIngredient.get(key);
    if (previous && previous.unit === item.unit) previous.amount += item.amount;
    else if (previous) {
      const conversion = { g: ["mass", 1], kg: ["mass", 1000], ml: ["volume", 1], l: ["volume", 1000], tsp: ["volume", 5], tbsp: ["volume", 15], cup: ["volume", 240], piece: ["count", 1] };
      const [kindA, factorA] = conversion[previous.unit] ?? ["count", 1];
      const [kindB, factorB] = conversion[item.unit] ?? ["count", 1];
      if (kindA === kindB) { previous.amount += item.amount * factorB / factorA; }
      else unresolvedMeasureConflicts.push({ recipe: row.titleEn, ingredient: item.name, keptUnit: previous.unit, skippedUnit: item.unit, skippedAmount: item.amount });
    } else byIngredient.set(key, { ingredient, amount: item.amount, unit: item.unit, order: byIngredient.size });
    if (!byIngredient.has(key)) byIngredient.set(key, { ingredient, amount: item.amount, unit: item.unit, order: byIngredient.size });
  }
  return [...byIngredient.values()].map(({ ingredient, amount, unit, order }) => ({
    ingredientId: ingredient.id, ingredient, amount: Number(amount.toFixed(3)), unit, order,
    isFlour: /flour|semolina/i.test(ingredient.nameEn), isWater: /^(?:water|drinking water)$/i.test(ingredient.nameEn),
  }));
}

function makeFamily(row, tags, registryByNorm, registryById, pendingIngredients) {
  const meta = metaFor(row);
  const titleFaValue = titleFa(row);
  const slug = row.provider === "iran2ube" ? row.providerId : `${slugify(row.titleEn)}-${row.providerId}`;
  const sourceProvider = row.provider === "TheMealDB" ? `TheMealDB #${row.providerId}` : row.provider;
  const source = `${sourceProvider} · ${meta.sourceUrl}`;
  const notesFa = [];
  const notesEn = [];
  const measureConflictStart = unresolvedMeasureConflicts.length;
  const formula = prepareFormula(row, registryByNorm, registryById, pendingIngredients);
  if (meta.servingsMissing) {
    notesFa.push("منبع تعداد وعده را مشخص نکرده؛ ۴ وعده فقط مقدار آغازین و قابل‌ویرایش برای مقیاس‌کردن است.");
    notesEn.push("The source does not specify servings; 4 is an editable starting point for scaling.");
  }
  if (meta.timeMissing) {
    notesFa.push("زمان آماده‌سازی و پخت در منبع مشخص نشده است.");
    notesEn.push("The source does not specify preparation or cooking time.");
  } else if (meta.splitEstimated) {
    notesFa.push("منبع زمان کل را داده؛ تفکیک آماده‌سازی و پخت برای نمایش اولیه تقریبی است.");
    notesEn.push("The source gives total time; the prep/cook split is an initial estimate.");
  }
  if (row.provider !== "TheMealDB") {
    notesFa.push("روش فارسی خلاصهٔ ویرایشی است؛ برای جزئیات همان روایت، منبع پیوندشده را ببینید.");
    notesEn.push("The Persian method is an editorial summary; consult the linked source for the full method.");
  }
  if (row.provider === "Diabetes UK") {
    notesFa.push("این رسپی از مجموعهٔ Diabetes UK آمده و توصیهٔ درمانی یا برنامهٔ شخصی تغذیه نیست.");
    notesEn.push("Listed by Diabetes UK; this is not personal medical or dietary advice.");
  }
  const measureConflicts = unresolvedMeasureConflicts.slice(measureConflictStart);
  if (measureConflicts.length) {
    notesFa.push("برای یک ماده، منبع هم‌زمان واحدهای ناسازگار داده؛ یک مقدار در فرمول محاسبه وارد شده و مورد دیگر در منبع پیوندشده بررسی شود.");
    notesEn.push("The source lists one ingredient in incompatible units; the formula keeps one amount and should be checked against the linked source.");
  }
  const originLineFa = notesFa.length ? ` ${notesFa.join(" ")}` : "";
  const originLineEn = notesEn.length ? ` ${notesEn.join(" ")}` : "";
  const descriptionFa = `${titleFaValue}؛ مواد و مقادیر به منبع ${sourceProvider} پیوند داده شده‌اند.${originLineFa}`;
  const descriptionEn = `${row.titleEn.trim()}; ingredients and source attribution are preserved from ${sourceProvider}.${originLineEn}`;
  const tagsSlugs = tagSlugsFor(row, tags, meta);
  const enSteps = cleanEnglishSteps(row.instructionsEn);
  const persian = persianSteps(row);
  const steps = persian.map((step, index) => ({ text_fa: step.text_fa, text_en: step.text_en || enSteps[index] || "" }));
  if (enSteps.length > steps.length) {
    for (const text_en of enSteps.slice(steps.length)) steps.push({ text_fa: "", text_en });
  }
  const time = meta.prepMin + meta.cookMin + meta.restMin;
  const difficulty = time > 240 || steps.length > 9 ? "advanced" : time > 90 ? "medium" : "easy";
  const targetPieces = Math.max(1, Number(meta.targetPieces) || Number(meta.servings) || 1);
  return {
    slug,
    verticalId: row.vertical,
    titleFa: titleFaValue,
    titleEn: row.titleEn.trim(),
    descriptionFa,
    descriptionEn,
    storyFa: [], storyEn: [],
    image: row.imageUrl || "",
    category: row.category || null,
    difficulty,
    prepMin: meta.prepMin,
    cookMin: meta.cookMin,
    restMin: meta.restMin || null,
    servings: meta.servings,
    showFormulaCalculator: false,
    published: true,
    statusFa: "published", statusEn: "published",
    accessLevel: "public",
    isPro: false,
    featured: false,
    approvalStatus: "approved",
    tagSlugs: tagsSlugs,
    tags: tagsSlugs.map((slug) => ({ slug })),
    variation: {
      slug: "classic", nameFa: "نسخهٔ منبع", nameEn: "Source version", source,
      targetPieces, targetWeightPerPieceG: 0,
      fermentType: "none", fermentHours: 0, fermentTempC: 0,
      servings: meta.servings,
      steps,
      published: true,
      statusFa: "published", statusEn: "published",
      accessLevel: "public", isPro: false,
      measureMode: "standard", ratioLabel: null,
      formula,
    },
    provider: row.provider,
    imageFromMealDb: Boolean(row.imageUrl),
    sourceUrl: meta.sourceUrl,
    importedTimeSplitEstimated: meta.splitEstimated,
    importedTimeMissing: meta.timeMissing,
    importedServingsMissing: meta.servingsMissing,
  };
}

async function main() {
  const dbUrl = resolveDatabaseUrl(process.env.DATABASE_URL, readFileSync(".env", "utf8"));
  const db = new PrismaClient({ datasources: { db: { url: dbUrl } }, log: ["error"] });
  try {
    const [verticals, tags, ingredientRegistry, existing] = await Promise.all([
      db.vertical.findMany({ select: { id: true } }),
      db.tag.findMany({ select: { slug: true, group: true } }),
      db.ingredient.findMany(),
      db.recipe.findMany({ select: { slug: true } }),
    ]);
    const verticalIds = new Set(verticals.map((item) => item.id));
    const tagSlugs = new Set(tags.map((item) => item.slug));
    const registryById = new Map(ingredientRegistry.map((item) => [item.id, item]));
    const registryByNorm = new Map();
    for (const ingredient of ingredientRegistry) {
      for (const key of [ingredient.id, ingredient.nameEn, ingredient.nameFa]) registryByNorm.set(norm(key), ingredient);
    }
    const existingSlugs = new Set(existing.map((item) => item.slug));
    const pendingIngredients = new Map();
    const families = raw.map((row) => makeFamily(row, tags, registryByNorm, registryById, pendingIngredients));
    const missingTags = [...new Set(families.flatMap((family) => family.tagSlugs).filter((slug) => !tagSlugs.has(slug)))];
    const missingVerticals = [...new Set(families.map((family) => family.verticalId).filter((id) => !verticalIds.has(id)))];
    const slugs = new Set();
    const duplicateSlugs = families.filter((family) => slugs.has(family.slug) || existingSlugs.has(family.slug)).map((family) => family.slug);
    for (const family of families) slugs.add(family.slug);
    const invalidFormulas = families.filter((family) => family.variation.formula.length === 0).map((family) => family.slug);
    const totalsByVertical = Object.fromEntries(["cooking", "bakery", "pastry", "health"].map((vertical) => [vertical, families.filter((f) => f.verticalId === vertical).length]));
    const allFormula = families.flatMap((family) => family.variation.formula);
    const nutritionCoverage = allFormula.filter((item) => item.ingredient.caloriesPer100g != null).length;
    const imageCount = families.filter((family) => family.image).length;
    const report = {
      mode: process.argv.includes("--apply") ? "apply" : "dry-run",
      total: families.length, byVertical: totalsByVertical,
      formulaRows: allFormula.length, ingredientsAlreadyKnown: allFormula.filter((item) => registryById.has(item.ingredientId)).length,
      newIngredientCount: pendingIngredients.size, formulaRowsWithKnownCalories: nutritionCoverage,
      images: imageCount, sourceLinks: new Set(families.map((f) => f.sourceUrl)).size,
      missingSourceTime: families.filter((f) => f.importedTimeMissing).length,
      estimatedPrepCookSplit: families.filter((f) => f.importedTimeSplitEstimated).length,
      sourceServingsNotSpecified: families.filter((f) => f.importedServingsMissing).length,
      missingFormula: invalidFormulas, duplicateSlugs, missingTags, missingVerticals,
      newIngredientsPreview: [...pendingIngredients.values()].slice(0, 35).map((i) => `${i.nameEn} / ${i.nameFa}`),
      unresolvedMeasureConflicts: unresolvedMeasureConflicts.slice(),
      titles: families.map((f) => ({ vertical: f.verticalId, slug: f.slug, fa: f.titleFa, en: f.titleEn, source: f.provider })),
    };
    if (missingTags.length || missingVerticals.length || duplicateSlugs.length || invalidFormulas.length) throw new Error(JSON.stringify({ missingTags, missingVerticals, duplicateSlugs, invalidFormulas }, null, 2));
    if (!process.argv.includes("--apply")) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    const added = [];
    await db.$transaction(async (tx) => {
      for (const ingredient of pendingIngredients.values()) {
        if (registryById.has(ingredient.id)) continue;
        await tx.ingredient.create({ data: {
          id: ingredient.id, nameFa: ingredient.nameFa, nameEn: ingredient.nameEn, type: ingredient.type,
          waterFactor: 1, unit: ingredient.unit,
          caloriesPer100g: null, proteinPer100g: null, carbsPer100g: null, fatPer100g: null, fiberPer100g: null,
          nutritionSource: null, nutritionUpdatedAt: null, foodonId: null, gtin: null, densityGperMl: null,
          verticals: { connect: [...new Set(families.filter((f) => f.variation.formula.some((x) => x.ingredientId === ingredient.id)).map((f) => f.verticalId))].map((id) => ({ id })) },
        } });
      }
      for (const family of families) {
        const created = await tx.recipe.create({
          data: {
            slug: family.slug, vertical: { connect: { id: family.verticalId } }, category: family.category,
            titleFa: family.titleFa, titleEn: family.titleEn, descriptionFa: family.descriptionFa, descriptionEn: family.descriptionEn,
            storyFa: family.storyFa, storyEn: family.storyEn, image: family.image, difficulty: family.difficulty,
            prepMin: family.prepMin, cookMin: family.cookMin, restMin: family.restMin, servings: family.servings,
            showFormulaCalculator: family.showFormulaCalculator, published: true, statusFa: "published", statusEn: "published",
            accessLevel: "public", isPro: false, featured: false, approvalStatus: "approved",
            tagSlugs: family.tagSlugs, relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
            tags: { connect: family.tags },
            variations: { create: {
              slug: family.variation.slug, nameFa: family.variation.nameFa, nameEn: family.variation.nameEn,
              source: family.variation.source, targetPieces: family.variation.targetPieces,
              targetWeightPerPieceG: family.variation.targetWeightPerPieceG,
              fermentType: family.variation.fermentType, fermentHours: family.variation.fermentHours,
              fermentTempC: family.variation.fermentTempC, servings: family.variation.servings,
              steps: family.variation.steps, published: true, statusFa: "published", statusEn: "published",
              accessLevel: "public", isPro: false, measureMode: "standard", ratioLabel: null,
            } },
          },
          include: { variations: { select: { id: true } } },
        });
        const variationId = created.variations[0].id;
        await tx.formulaItem.createMany({ data: family.variation.formula.map((item) => ({
          variationId, ingredientId: item.ingredientId, bakersPct: item.amount, unit: item.unit,
          isFlour: item.isFlour, isWater: item.isWater, order: item.order,
        })) });
        added.push(family.slug);
      }
    }, { timeout: 120000 });
    console.log(JSON.stringify({ ...report, created: added.length, createdByVertical: totalsByVertical, addedSlugs: added }, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
