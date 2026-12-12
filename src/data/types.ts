import type { PixelSceneValue } from "@/lib/schemas/content-json";

/**
 * BYTE content model — bilingual by contract.
 * Every displayable text field exists as `xxx_fa` / `xxx_en` pairs.
 * Verticals are open-ended: add a new database vertical and every
 * filter/world-card UI picks it up automatically.
 */

export type VerticalId = string; // "bakery" | "pastry" | "coffee" | "drinks" | ... (open)
export type ContentAccessLevel = "public" | "club" | "pro";
export type ColorToken =
  | "mustard"
  | "brand"
  | "crust"
  | "leaf"
  | "blue"
  | "olive"
  | "cooking"
  | "health";

export interface Vertical {
  id: VerticalId;
  name_fa: string;
  name_en: string;
  /** token from the BYTE palette — mapped to utility classes in src/lib/vertical-colors.ts */
  color: ColorToken;
  tagline_fa: string;
  tagline_en: string;
  /** ONT1 — short hero subtitle (null in DB → absent); ≤160, bilingual pair */
  subtitle_fa?: string;
  subtitle_en?: string;
}

export interface Ingredient {
  id: string;
  name_fa: string;
  name_en: string;
  type: "flour" | "water" | "salt" | "leaven" | "fat" | "additive";
  /** Curated conversion facts; nullable/omitted means cross-dimension conversion is unavailable. */
  density_g_per_ml?: number | null;
  cup_weight_g?: number | null;
  piece_weight_g?: number | null;
}

export interface FormulaTarget {
  pieces: number;
  weight_per_piece_g: number;
}

export interface FormulaItem {
  /** id from the PostgreSQL ingredient registry */
  ingredient: string;
  /** baker's percentage (flour = 100) */
  bakers_pct: number;
  is_flour?: boolean;
  is_water?: boolean;
  /**
   * UNIFIED QUANTITY MODEL — the row's quantity unit (standard/ratio modes).
   * Absent for baker's-mode rows (legacy "g" rows too) so existing bread
   * payloads stay byte-identical.
   */
  unit?: string;
}

export interface Formula {
  target: FormulaTarget;
  items: FormulaItem[];
}

export type FermentationType = "room" | "cold" | string; // open for biga/poolish later

export interface Fermentation {
  time_h: number;
  temp_c: number;
  type: FermentationType;
}

/**
 * Structured METHOD step (CHANGE 3) — one bilingual block per step.
 * Replaces the old parallel steps_fa[]/steps_en[] string arrays.
 */
export interface StepBlock {
  text_fa: string;
  text_en: string;
  /** optional step photo path (reserved for the admin media step) */
  image?: string;
  /** optional duration in whole minutes — renders a mono timer chip */
  timer_min?: number;
  /** Optional mode-specific action for Cook/Bake/Brew/Mix guidance. */
  mode_stage?:
    | "prep" | "heat" | "cook" | "rest" | "serve"
    | "mix" | "ferment" | "shape" | "proof" | "preheat" | "bake" | "cool"
    | "bloom" | "pour" | "steep" | "finish"
    | "build" | "shake" | "stir" | "blend" | "strain" | "garnish";
  /** Optional explicit animated pixel-art kitchen diorama for Cook Mode. */
  pixel_scene?: PixelSceneValue;
  /** Preferred precise timer duration; legacy timer_min remains supported. */
  duration_seconds?: number;
  /** Brew-only amount of water added during this step, in grams. */
  water_add_g?: number;
  /** PRO tip flag — visible with a chip for now; CHANGE 7 gates it */
  is_pro_tip?: boolean;
  /** Optional level for exclusive editorial blocks; old PRO tips map to Club. */
  access_level?: ContentAccessLevel;
  /**
   * SERVER-SET LOCK MARKER (R5b Phase 3): when gating is ON and the
   * viewer is not a member, the data layer replaces the REAL text with
   * a locked placeholder BEFORE the payload leaves the server and sets
   * this flag — the UI renders the locked block (never the real text).
   * Absent when gating is OFF (today's exact shape). Server-only field:
   * the client never sets it.
   */
  locked?: boolean;
}

export interface LockedPreviewSummary {
  step_count?: number;
  pro_tip_count?: number;
  has_pro_notes?: boolean;
  has_troubleshooting?: boolean;
  takeaways_count?: number;
  paragraph_count?: number;
}

export interface Variation {
  servings?: number;
  /** C1 — author attribution for this written variation, not the family. */
  author?: PublicAuthor;
  /** DB id — stable under slug renames; the comments contentId (R5a item 4) */
  id: string;
  access_level?: ContentAccessLevel;
  content_locked?: true;
  locked_summary?: LockedPreviewSummary;
  slug: string;
  name_fa: string;
  name_en: string;
  formula: Formula;
  fermentation: Fermentation;
  steps: StepBlock[];
  source: string;
  video_url?: string;
  /** Optional per-variation override; absent values inherit the family difficulty. */
  difficulty?: Difficulty;
  /**
   * PRO NOTES (R5b Phase 3) — served ONLY when gating is ON and the
   * viewer is unlocked (admin/member); the formula stays free, this is
   * the baker's private notebook. Absent when gating is OFF (today's
   * exact shape) and when the viewer is locked.
   */
  pro_notes?: { fa: string | null; en: string | null };
  /**
   * SERVER-SET LOCK MARKER (R5b Phase 3): the row HAS pro notes in the
   * DB but the viewer is locked — the UI renders a locked PRO NOTES
   * block. Never present together with pro_notes.
   */
  pro_notes_locked?: true;
  /** How the formula is measured. Public projections always include this. */
  measure_mode?: "bakers" | "standard" | "ratio";
  ratio_label?: string | null;
  /** Validated per-variation oven profile, when supplied by the editor. */
  baking_profile?: import("@/lib/schemas/content-json").BakingProfile;
  /** Ordered manual relations for this variation; family links are inherited at render time. */
  related_article_ids?: string[];
  related_product_ids?: string[];
  related_tool_ids?: string[];
}

export type Difficulty = "easy" | "medium" | "advanced" | "professional";

/**
 * C1 AUTHOR ATTRIBUTION — public-safe author projection. Present ONLY when
 * the user has a public profile slug (unpublished authors never reach the
 * browser); name falls back to the email local-part when unset.
 */
export interface PublicAuthor {
  name: string;
  title: string | null;
  avatar: string | null;
  slug: string | null;
  username: string | null;
}

/**
 * Tag registry entry — every content tag resolves here for its bilingual
 * name. `tags` arrays on recipes/articles/products store THESE slugs.
 */
export interface Tag {
  /** seed rows: id === slug · DB-created rows (admin phase): cuid */
  id: string;
  /** URL key → /tags/:slug */
  slug: string;
  name_fa: string;
  name_en: string;
  /** Registry facet group; public article listings use article-type tags as a dedicated filter. */
  group?: string | null;
}

/**
 * PHASE 1.3 — public projections of the recipe JSON columns
 * (nutritionJson / equipmentJson / tipsJson). Shapes mirror the editor's
 * stored rows (snake_case public convention; the editor's camelCase
 * `dailyValue` normalizes to `daily_value` in the mapper). Rows are
 * sanitized server-side — malformed entries never reach the browser.
 */
export interface NutritionRow {
  label: string;
  amount: string;
  unit: string;
  daily_value?: string;
}

export interface EquipmentRow {
  name: string;
  link?: string;
  image?: string;
}

export interface TipRow {
  text_fa: string;
  text_en: string;
  is_pro_tip?: boolean;
}

/**
 * T1 — public projections of the rich-content columns. Shapes mirror the
 * editor's stored rows (snake_case). Rows are sanitized server-side —
 * malformed entries never reach the browser.
 */
export interface FaqRow {
  q_fa: string;
  q_en: string;
  a_fa: string;
  a_en: string;
}

export interface ScheduleRow {
  title_fa: string;
  title_en: string;
  desc_fa?: string;
  desc_en?: string;
}

export interface CareBlocks {
  storage_fa?: string;
  storage_en?: string;
  reheat_fa?: string;
  reheat_en?: string;
  freeze_fa?: string;
  freeze_en?: string;
}

export interface TakeawayRow {
  text_fa: string;
  text_en: string;
}

/**
 * R1/P3 — public projections of the vertical-builder columns. These are
 * THE content-json registry output shapes (imported, never re-declared —
 * the sanitizers in src/data/index.ts return exactly these).
 */
export type {
  TroubleshootRow,
  TempGuideRow,
  SubstitutionRow,
  BrewParams,
  ServeParams,
} from "@/lib/schemas/content-json";

export interface RecipeFamily {
  /** Stable backend ID used to resolve older curated links after slug migrations. */
  id?: string;
  secondary_verticals?: string[];
  slug: string;
  access_level?: ContentAccessLevel;
  content_locked?: true;
  locked_summary?: LockedPreviewSummary;
  title_fa: string;
  title_en: string;
  vertical: VerticalId;
  category: string;
  difficulty: Difficulty;
  prep_min: number;
  cook_min: number;
  description_fa: string;
  description_en: string;
  meta_title_fa?: string;
  meta_title_en?: string;
  meta_description_fa?: string;
  meta_description_en?: string;
  /** multi-paragraph editorial story */
  story_fa: string[];
  story_en: string[];
  image: string;
  /** tag slugs referencing the PostgreSQL tag registry */
  tags: string[];
  /** Whether the public recipe pages should show formula/scaling tools. */
  show_formula_calculator?: boolean;
  /** home page hero pick (optional) */
  featured?: boolean;
  /** Latest public edit across the family and its published variations. */
  updated_at?: string;
  /** PHASE 1.3 — extended fields; servings defaults to four in public data. */
  servings?: number;
  nutrition?: NutritionRow[];
  equipment?: EquipmentRow[];
  tips?: TipRow[];
  variations: Variation[];
  /** related_content triple — sibling recipe family slugs */
  related_recipe_ids: string[];
  /** article slugs from the database article collection */
  related_article_ids: string[];
  /** product slugs from the database product collection */
  related_product_ids: string[];
  /** Ordered live calculator slugs selected for this family. */
  related_tool_ids?: string[];
  /** PHASE 3A — partner attribution (absent for BYTE-owned editorial) */
  partner?: PartnerRef;
  /** T1 — rich content; absent/empty when the recipe has none */
  rest_min?: number;
  video_url?: string;
  why_works_fa?: string;
  why_works_en?: string;
  safety_fa?: string;
  safety_en?: string;
  care?: CareBlocks;
  schedule?: ScheduleRow[];
  faq?: FaqRow[];
  /** R1/P3 — vertical-builder fields (absent when empty) */
  troubleshooting?: import("@/lib/schemas/content-json").TroubleshootRow[];
  temp_guide?: import("@/lib/schemas/content-json").TempGuideRow[];
  substitutions?: import("@/lib/schemas/content-json").SubstitutionRow[];
  brew_params?: import("@/lib/schemas/content-json").BrewParams;
  serve_params?: import("@/lib/schemas/content-json").ServeParams;
}

/** Small home-card projection. Recipe pages and catalog filters still use RecipeFamily. */
export type RecipeCardSummary = Pick<
  RecipeFamily,
  | "slug"
  | "title_fa"
  | "title_en"
  | "vertical"
  | "category"
  | "difficulty"
  | "prep_min"
  | "cook_min"
  | "description_fa"
  | "description_en"
  | "image"
  | "tags"
  | "partner"
> & { variationCount: number };

/**
 * Article body BLOCK (R4c-2) — extensible editorial model.
 * "paragraph" renders exactly like the pre-blocks string[] era (identical
 * DOM); "image" renders in the retro frame. Storage: Article.bodyFa/bodyEn
 * Json. Legacy string[] rows are normalized by the mapper on read.
 */
export type ArticleBlock =
  | { type: "paragraph"; text: string }
  | { type: "image"; src: string; alt_fa?: string; alt_en?: string }
  | { type: "video"; url: string; caption_fa?: string; caption_en?: string };

export interface Article {
  /** DB id — stable under slug renames; the comments contentId (R5a item 4) */
  id: string;
  access_level?: ContentAccessLevel;
  content_locked?: true;
  locked_summary?: LockedPreviewSummary;
  is_sample?: boolean;
  slug: string;
  title_fa: string;
  title_en: string;
  excerpt_fa: string;
  excerpt_en: string;
  meta_title_fa?: string;
  meta_title_en?: string;
  meta_description_fa?: string;
  meta_description_en?: string;
  /** editorial body — BLOCK model (R4c-2): paragraphs + images */
  body_fa: ArticleBlock[];
  body_en: ArticleBlock[];
  cover: string;
  vertical: VerticalId;
  /** tag slugs referencing the PostgreSQL tag registry */
  tags: string[];
  /** related_content triple — recipe family slugs */
  related_recipe_ids: string[];
  /** sibling note slugs */
  related_article_ids: string[];
  /** product slugs from the database product collection */
  related_product_ids: string[];
  /** live calculator slugs from the tools registry */
  related_tool_ids?: string[];
  /** C1 author — absent when unattributed or author has no public slug */
  author?: PublicAuthor;
  publish_date: string; // ISO
  /** Last public edit timestamp from the database row. */
  updated_at?: string;
  /** Server-derived estimates retained when article bodies are omitted from catalog payloads. */
  reading_minutes_fa?: number;
  reading_minutes_en?: number;
  /** T1 — rich content; absent/empty when the article has none */
  takeaways?: TakeawayRow[];
  series_name?: string;
  series_position?: number;
}

/** A mixed editorial playlist, ordered by its stable database position. */
export type ContentPlaylistKind = "recipe" | "article" | "product";
export type ContentPlaylistCollectionKind = ContentPlaylistKind | "mixed";
export interface ContentPlaylistPlacement {
  slot: "home" | "index" | "vertical";
  vertical_id: string | null;
  position: number;
  starts_at: string | null;
  ends_at: string | null;
}

export interface ContentPlaylistEntry {
  id: string;
  position: number;
  kind: ContentPlaylistKind;
  slug: string;
}

export interface ContentPlaylist {
  id: string;
  slug: string;
  title_fa: string;
  title_en: string;
  description_fa: string | null;
  description_en: string | null;
  kind: ContentPlaylistCollectionKind;
  layout: "ordered" | "grouped";
  cover_image: string | null;
  cover_alt_fa: string | null;
  cover_alt_en: string | null;
  meta_title_fa: string | null;
  meta_title_en: string | null;
  meta_description_fa: string | null;
  meta_description_en: string | null;
  social_image: string | null;
  show_page_after_end: boolean;
  placements: ContentPlaylistPlacement[];
  items: ContentPlaylistEntry[];
}

export interface ProductVariant {
  id: string;
  name_fa: string;
  name_en: string;
  sku?: string | null;
  price_fa?: string;
  price_en?: string;
  price_toman?: string;
  in_stock: boolean;
  stock_quantity?: number | null;
}

/**
 * PANTRY product — minimal commerce surface (display only; checkout is
 * NOT in scope). Public pages show only docs with published: true.
 */
export interface Product {
  /** Stable backend ID used to resolve older curated links after slug migrations. */
  id?: string;
  slug: string;
  name_fa: string;
  name_en: string;
  blurb_fa: string;
  blurb_en: string;
  meta_title_fa?: string;
  meta_title_en?: string;
  meta_description_fa?: string;
  meta_description_en?: string;
  /** display strings — localized prices are editorial, not computed */
  price_fa?: string;
  price_en?: string;
    /** canonical verified whole Toman amount; absent/null means not reviewed */
    price_toman?: string;
  image?: string;
  vertical?: VerticalId;
  published: boolean;
  /** Last public edit timestamp from the database row. */
  updated_at?: string;
  /** tag slugs referencing the PostgreSQL tag registry */
  tags: string[];
  /** related_content triple */
  related_recipe_ids: string[];
  related_article_ids: string[];
  related_product_ids: string[];
  /** live calculator slugs from the tools registry */
  related_tool_ids?: string[];
  /* ---- /shop/:slug detail surface (R5a item 2) ---- */
  /** editorial "why we chose it" — admin-managed, fa/en */
  why_chose_fa?: string | null;
  why_chose_en?: string | null;
  /** storefront flag — honest chip on the detail page */
  in_stock: boolean;
  /** stock keeping unit (unique) — mono on the detail page + Product JSON-LD */
  sku?: string | null;
  /** gallery beyond the primary image (imagesJson) — sanitized string[] */
  images?: string[];
  /** active purchasable variants (absent when product has no published variants) */
  variants?: ProductVariant[];
  /** PHASE 3A — partner attribution (absent for BYTE-owned editorial) */
  partner?: PartnerRef;
}

/** PHASE 3A — public-safe partner projection on partner-owned content. */
export interface PartnerRef {
  name: string;
  slug: string;
}

/* MEGA P3: the LabModule interface was retired with lab-modules.json —
   the BYTE LAB hub now renders from src/lib/tools/calculator-registry.ts. */
