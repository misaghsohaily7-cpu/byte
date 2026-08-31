# PROJECT SNAPSHOT — BYTE — PART 2 (KEY FILES, VERBATIM)

---

═══ PART 4 — KEY FILES (full content, verbatim) ═══

> Honesty notes before the paste:
> - There is **no Firebase init file** → item 4 shows the real equivalent (`src/lib/db.ts`, the Prisma singleton).
> - There is **no firestore.rules** → item 5 states the real security model and pastes the actual guard pattern used.
> - There is **no separate "auth context" file** → the client uses `next-auth/react`'s `useSession` directly inside screens/components; the server side is `src/lib/auth.ts`. There is **no admin route guard** because **no /admin routes exist**; the only guards in the codebase are API-route `getServerSession` checks (pattern shown under item 5).
> - Secrets: the only env value is the SQLite path — masked.

## 1. `package.json` (dependencies + scripts only)

```json
{
  "scripts": {
    "dev": "next dev -p 3000 2>&1 | tee dev.log",
    "build": "next build && cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/",
    "start": "NODE_ENV=production bun .next/standalone/server.js 2>&1 | tee server.log",
    "lint": "eslint .",
    "db:push": "prisma db push --accept-data-loss",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:reset": "prisma migrate reset"
  },
  "dependencies": {
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/sortable": "^10.0.0",
    "@dnd-kit/utilities": "^3.2.2",
    "@fontsource/estedad": "^5.3.0",
    "@hookform/resolvers": "^5.1.1",
    "@mdxeditor/editor": "^3.39.1",
    "@prisma/client": "^6.11.1",
    "@radix-ui/react-accordion": "^1.2.11",
    "@radix-ui/react-alert-dialog": "^1.1.14",
    "@radix-ui/react-aspect-ratio": "^1.1.7",
    "@radix-ui/react-avatar": "^1.1.10",
    "@radix-ui/react-checkbox": "^1.3.2",
    "@radix-ui/react-collapsible": "^1.1.11",
    "@radix-ui/react-context-menu": "^2.2.15",
    "@radix-ui/react-dialog": "^1.1.14",
    "@radix-ui/react-dropdown-menu": "^2.1.15",
    "@radix-ui/react-hover-card": "^1.1.14",
    "@radix-ui/react-label": "^2.1.7",
    "@radix-ui/react-menubar": "^1.1.15",
    "@radix-ui/react-navigation-menu": "^1.2.13",
    "@radix-ui/react-popover": "^1.1.14",
    "@radix-ui/react-progress": "^1.1.7",
    "@radix-ui/react-radio-group": "^1.3.7",
    "@radix-ui/react-scroll-area": "^1.2.9",
    "@radix-ui/react-select": "^2.2.5",
    "@radix-ui/react-separator": "^1.1.7",
    "@radix-ui/react-slider": "^1.3.5",
    "@radix-ui/react-slot": "^1.2.3",
    "@radix-ui/react-switch": "^1.2.5",
    "@radix-ui/react-tabs": "^1.1.12",
    "@radix-ui/react-toast": "^1.2.14",
    "@radix-ui/react-toggle": "^1.1.9",
    "@radix-ui/react-toggle-group": "^1.1.10",
    "@radix-ui/react-tooltip": "^1.2.7",
    "@reactuses/core": "^6.0.5",
    "@tanstack/react-query": "^5.82.0",
    "@tanstack/react-table": "^8.21.3",
    "bcryptjs": "^3.0.3",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "cmdk": "^1.1.1",
    "date-fns": "^4.1.0",
    "embla-carousel-react": "^8.6.0",
    "framer-motion": "^12.23.2",
    "input-otp": "^1.4.2",
    "lucide-react": "^0.525.0",
    "next": "^16.1.1",
    "next-auth": "^4.24.11",
    "next-intl": "^4.3.4",
    "next-themes": "^0.4.6",
    "prisma": "^6.11.1",
    "react": "^19.0.0",
    "react-day-picker": "^9.8.0",
    "react-dom": "^19.0.0",
    "react-hook-form": "^7.60.0",
    "react-markdown": "^10.1.0",
    "react-resizable-panels": "^3.0.3",
    "react-router-dom": "^7.18.3",
    "react-syntax-highlighter": "^15.6.1",
    "recharts": "^2.15.4",
    "sharp": "^0.34.3",
    "sonner": "^2.0.6",
    "tailwind-merge": "^3.3.1",
    "tailwindcss-animate": "^1.0.7",
    "uuid": "^11.1.0",
    "vaul": "^1.1.2",
    "z-ai-web-dev-sdk": "^0.0.18",
    "zod": "^4.0.2",
    "zustand": "^5.0.6"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/bcryptjs": "^3.0.0",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "bun-types": "^1.3.4",
    "eslint": "^9",
    "eslint-config-next": "^16.1.1",
    "tailwindcss": "^4",
    "tw-animate-css": "^1.3.5",
    "typescript": "^5"
  }
}
```

## 2. The router file — `src/byte-app.tsx` (all routes, public + "admin")

**There are no admin routes.** Everything below is public (except /me, which is client-side guarded by a session check inside the screen, not by a route guard).

```tsx
"use client";

import { useEffect } from "react";
import { HashRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { SessionProvider } from "next-auth/react";
import { LanguageProvider } from "@/context/language-context";
import { FavoritesProvider } from "@/context/favorites-context";
import { getRandomVariation } from "@/data";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { HomeScreen } from "@/screens/home-screen";
import { RecipesScreen } from "@/screens/recipes-screen";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";
import { VariationScreen } from "@/screens/variation-screen";
import { LogScreen } from "@/screens/log-screen";
import { ArticleScreen } from "@/screens/article-screen";
import { TagsScreen } from "@/screens/tags-screen";
import { SearchScreen } from "@/screens/search-screen";
import { FavoritesScreen } from "@/screens/favorites-screen";
import { ToolsScreen } from "@/screens/tools-screen";
import { DoughCalculatorScreen } from "@/screens/dough-calculator-screen";
import { ShopScreen } from "@/screens/shop-screen";
import { AboutScreen } from "@/screens/about-screen";
import { ContactScreen } from "@/screens/contact-screen";
import { AuthScreen } from "@/screens/auth-screen";
import { MeScreen } from "@/screens/me-screen";
import { AccountSync } from "@/components/system/account-sync";
import { ConstructionScreen } from "@/screens/construction-screen";
import { FoundationScreen } from "@/screens/foundation-screen";

/** Reset scroll on every route change (hash router keeps it otherwise). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/**
 * Global terminal reflexes:
 *   "/" → jump to search · "R" → throw the dice (random variation).
 * Both use the PHYSICAL key (e.code) so they work on Persian keyboard
 * layouts too, and are ignored while typing in inputs/textareas/
 * contenteditables or with modifiers held (no Cmd+R ambush).
 */
function KeyShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        navigate("/search");
      } else if (e.code === "KeyR") {
        e.preventDefault();
        const { recipeSlug, variationSlug } = getRandomVariation();
        navigate(`/recipes/${recipeSlug}/${variationSlug}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
  return null;
}

/**
 * A11y skip link — focuses the main content wrapper.
 * Implemented as a button (NOT href="#id") because the app is hash-routed:
 * an anchor hash change would hijack the router URL.
 */
function SkipToContent() {
  return (
    <button
      type="button"
      onClick={() => {
        const main = document.getElementById("byte-main");
        main?.focus();
        main?.scrollIntoView({ block: "start" });
      }}
      className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-[60] focus:cursor-pointer focus:border-2 focus:border-ink focus:bg-brand focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:font-bold focus:text-surface"
    >
      SKIP TO CONTENT
    </button>
  );
}

function Shell() {
  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      {/* a11y: keyboard users can jump straight past the header chrome */}
      <SkipToContent />
      <ScrollToTop />
      <KeyShortcuts />
      <Header />
      {/* invisible: one-time sign-in sync for MY_FORMULAS.DAT (favorites sync inside their provider) */}
      <AccountSync />
      <div id="byte-main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/recipes" element={<RecipesScreen />} />
          <Route path="/recipes/:slug" element={<RecipeFamilyScreen />} />
          <Route path="/recipes/:slug/:variation" element={<VariationScreen />} />
          <Route path="/log" element={<LogScreen />} />
          <Route path="/log/:slug" element={<ArticleScreen />} />
          <Route path="/tags/:slug" element={<TagsScreen />} />
          <Route path="/tools" element={<ToolsScreen />} />
          <Route path="/tools/dough" element={<DoughCalculatorScreen />} />
          <Route path="/shop" element={<ShopScreen />} />
          <Route path="/search" element={<SearchScreen />} />
          <Route path="/favorites" element={<FavoritesScreen />} />
          <Route path="/about" element={<AboutScreen />} />
          <Route path="/contact" element={<ContactScreen />} />
          <Route path="/login" element={<AuthScreen mode="login" />} />
          <Route path="/register" element={<AuthScreen mode="register" />} />
          <Route path="/me" element={<MeScreen />} />
          <Route path="/foundation" element={<FoundationScreen />} />
          <Route path="*" element={<ConstructionScreen />} />
        </Routes>
      </div>
      <Footer />
      <BackToTop />
    </div>
  );
}

export default function ByteApp() {
  return (
    <SessionProvider>
      <LanguageProvider>
        <FavoritesProvider>
          <HashRouter>
            <Shell />
          </HashRouter>
        </FavoritesProvider>
      </LanguageProvider>
    </SessionProvider>
  );
}
```

Server-side mount — `src/app/page.tsx` (the ONLY App Router page):
```tsx
import dynamic from "next/dynamic";

const ByteClient = dynamic(() => import("@/byte-client"), { ssr: false });

export default function Page() {
  return <ByteClient />;
}
```

## 3. Auth — `src/lib/auth.ts` + session types (+ the guard truth)

```ts
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";

/**
 * BYTE.ID — auth config (CHANGE 5 / C5-1).
 *
 * - Credentials (email + bcrypt password) is the primary provider.
 * - Decision C: the Google provider is registered ONLY when
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET exist in the environment,
 *   and the UI only shows the Google button when
 *   NEXT_PUBLIC_GOOGLE_ENABLED === "true" — honest UI, no dead buttons.
 * - Session is JWT (no server sessions table) carrying id + role so
 *   staff-only APIs (C5-4 admin) can scope on the session alone.
 */

function googleProvider() {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return [];
  }
  return [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ];
}

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    CredentialsProvider({
      name: "BYTE.ID",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        const user = await db.user.findUnique({ where: { email } });
        if (!user?.passwordHash) return null;

        const ok = await compare(password, user.passwordHash);
        if (!ok) return null;

        return { id: user.id, email: user.email, name: user.name, role: user.role };
      },
    }),
    ...googleProvider(),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "user";
      }
      // C5-2: PATCH /api/me → client calls update({ name }) → the new name
      // lands in the JWT without a full re-sign-in.
      if (trigger === "update" && typeof session?.name === "string") {
        token.name = session.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? "";
        session.user.role = (token.role as string) ?? "user";
      }
      return session;
    },
  },
};
```

`src/types/next-auth.d.ts`:
```ts
import type { DefaultSession } from "next-auth";

/**
 * BYTE.ID session shape (CHANGE 5 / C5-1):
 * every session carries the user id + role ("user" | "staff") so
 * client UI and staff-only APIs can scope on the session alone.
 */
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
    } & DefaultSession["user"];
  }

  interface User {
    role?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
  }
}
```

**Admin route guard:** **DOES NOT EXIST** — there are no /admin routes to guard. The only session checks in the codebase are inside API route handlers (pattern in item 5). `/me` protection is client-side: the screen redirects to /login when `useSession` reports unauthenticated (cosmetic guard, data APIs enforce the real one).

## 4. Database init — `src/lib/db.ts` (the real equivalent of "Firebase init"; no Firebase exists)

```ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['query'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
```

`.env` (masked — the only file, and the only key):
```
DATABASE_URL=file:***MASKED***
```

## 5. `firestore.rules` — DOES NOT EXIST

There are no declarative security rules in this project. The security model is **server-side session guards inside Next.js API route handlers**. This is the complete guard pattern as actually implemented (from `src/app/api/me/route.ts`; the formulas/favorites routes use the same shape):

```ts
const session = await getServerSession(authOptions);
if (!session?.user?.id) {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}
// …all queries then scope by the session user id, e.g.:
await db.savedFormula.deleteMany({ where: { userId, key } });   // userId = session.user.id
```

**Security gaps this leaves open** (detailed in Part 7): `role` is never checked by any endpoint (no staff-only API exists yet); registration is open to anyone (first user already claimed staff — any subsequent signup becomes a plain "user", so no privilege escalation, but there's also no invite/verification); rate limiting: none; CSRF: NextAuth's built-in tokens cover /api/auth/*, custom routes rely on same-site cookies.

## 6. The data repository layer — `src/data/index.ts` (complete, 401 lines)

This is the ONLY module allowed to touch the JSON content files — the repository boundary. Swapping JSON for a DB was the stated design intent; UI never imports JSON directly.

```ts
import ui from "./ui.json";
import verticalsData from "./verticals.json";
import ingredientsData from "./ingredients.json";
import recipesData from "./recipes.json";
import articlesData from "./articles.json";
import tagsData from "./tags.json";
import productsData from "./products.json";
import type {
  Article,
  Formula,
  Ingredient,
  Product,
  RecipeFamily,
  Tag,
  Variation,
  Vertical,
} from "./types";

export type {
  Article,
  Difficulty,
  Fermentation,
  FermentationType,
  Formula,
  FormulaItem,
  FormulaTarget,
  Ingredient,
  Product,
  RecipeFamily,
  StepBlock,
  Tag,
  Variation,
  Vertical,
} from "./types";
// shared aliases
export type Bilingual = Record<string, unknown>;
export type Lang = "fa" | "en";

/**
 * BYTE data layer — the ONLY module allowed to touch JSON content files.
 * Swapping this file for a real database later must not change any UI code.
 *
 * Bilingual convention: every localizable field exists as `xxx_fa` / `xxx_en` pairs.
 * Persian (fa) is the default language of the product.
 */

export const UI = ui as unknown as Record<string, Record<string, unknown>>;
export const VERTICALS = verticalsData as unknown as Vertical[];
export const INGREDIENTS = ingredientsData as unknown as Ingredient[];
export const RECIPES = recipesData as unknown as RecipeFamily[];
export const ARTICLES = articlesData as unknown as Article[];
export const TAGS = tagsData as unknown as Tag[];
export const PRODUCTS = productsData as unknown as Product[];

/* ------------------------------------------------------------------ */
/* Bilingual field picking                                             */
/* ------------------------------------------------------------------ */

/**
 * Pick the `${field}_${lang}` value from a bilingual object.
 * Falls back: current lang → fa → en → empty string.
 */
export function pickField(obj: Bilingual, field: string, lang: Lang): string {
  const primary = obj[`${field}_${lang}`];
  if (typeof primary === "string" && primary.trim()) return primary;
  const fa = obj[`${field}_fa`];
  if (typeof fa === "string" && fa.trim()) return fa;
  const en = obj[`${field}_en`];
  if (typeof en === "string" && en.trim()) return en;
  return "";
}

/* ------------------------------------------------------------------ */
/* Persian-aware text normalization (search, step 7)                   */
/* ------------------------------------------------------------------ */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Normalize a string for Persian-aware search:
 * - Arabic yeh/keh → Persian yeh/kaf (ي→ی, ك→ک)
 * - strip ZWNJ (نیم‌فاصله)
 * - Persian (۰-۹) and Arabic-Indic (٠-٩) digits → Latin digits
 */
export function normalizeFa(input: string): string {
  return input
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, "")
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .toLowerCase()
    .trim();
}

/* ------------------------------------------------------------------ */
/* Query helpers (pure, synchronous, read-only)                        */
/* ------------------------------------------------------------------ */

export function getVerticals(): Vertical[] {
  return VERTICALS;
}

export function getVertical(id: string): Vertical | undefined {
  return VERTICALS.find((v) => v.id === id);
}

export function getRecipes(vertical?: string): RecipeFamily[] {
  return vertical ? RECIPES.filter((r) => r.vertical === vertical) : [...RECIPES];
}

export function getRecipeBySlug(slug: string): RecipeFamily | undefined {
  return RECIPES.find((r) => r.slug === slug);
}

export function getVariation(
  recipeSlug: string,
  variationSlug: string,
): { recipe: RecipeFamily; variation: Variation } | undefined {
  const recipe = getRecipeBySlug(recipeSlug);
  const variation = recipe?.variations.find((v) => v.slug === variationSlug);
  return recipe && variation ? { recipe, variation } : undefined;
}

export function getFeaturedRecipe(): RecipeFamily {
  return RECIPES.find((r) => r.featured) ?? RECIPES[0];
}

export function getArticles(vertical?: string): Article[] {
  const list = vertical ? ARTICLES.filter((a) => a.vertical === vertical) : [...ARTICLES];
  return list.sort((a, b) => b.publish_date.localeCompare(a.publish_date));
}

export function getArticleBySlug(slug: string): Article | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getLatestArticles(count: number): Article[] {
  return getArticles().slice(0, count);
}

export function getRelatedArticles(recipe: RecipeFamily): Article[] {
  return recipe.related_article_ids
    .map((slug) => getArticleBySlug(slug))
    .filter((a): a is Article => Boolean(a));
}

export function getRelatedRecipes(article: Article): RecipeFamily[] {
  return article.related_recipe_ids
    .map((slug) => getRecipeBySlug(slug))
    .filter((r): r is RecipeFamily => Boolean(r));
}

/**
 * All article tags with usage counts, sorted most-used first (ties: A→Z).
 * Feeds the /log tag filter chips and doubles as seed data for step-7 search.
 */
export function getArticleTags(): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const a of ARTICLES) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* ------------------------------------------------------------------ */
/* Tags registry (tags.json) + PANTRY products (products.json)         */
/* ------------------------------------------------------------------ */

export function getTags(): Tag[] {
  return TAGS;
}

export function getTagBySlug(slug: string): Tag | undefined {
  return TAGS.find((t) => t.slug === slug);
}

/**
 * Published-only content bundle for one tag — feeds the /tags/:slug page.
 * Articles are date-desc (same contract as /log).
 */
export function getTaggables(slug: string): {
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
} {
  return {
    recipes: RECIPES.filter((r) => r.tags.includes(slug)),
    articles: getArticles().filter((a) => a.tags.includes(slug)),
    products: PRODUCTS.filter((p) => p.published && p.tags.includes(slug)),
  };
}

/**
 * Raw usage counts (incl. unpublished products) — feeds the admin's
 * "tag is in use" delete warning.
 */
export function getTagUsage(slug: string): {
  recipes: number;
  articles: number;
  products: number;
} {
  return {
    recipes: RECIPES.filter((r) => r.tags.includes(slug)).length,
    articles: ARTICLES.filter((a) => a.tags.includes(slug)).length,
    products: PRODUCTS.filter((p) => p.tags.includes(slug)).length,
  };
}

/**
 * Normalized tag lookup across slug + both names — powers the editor
 * multi-select search and its create-on-type existence check.
 */
export function searchTags(query: string): Tag[] {
  const q = normalizeFa(query);
  if (!q) return [];
  return TAGS.filter((t) =>
    [t.slug, t.name_fa, t.name_en].some((v) => normalizeFa(v).includes(q)),
  );
}

/** Published products, optionally filtered by world. Shop shelf contract. */
export function getProducts(vertical?: string): Product[] {
  const list = vertical ? PRODUCTS.filter((p) => p.vertical === vertical) : [...PRODUCTS];
  return list.filter((p) => p.published);
}

export function getProductBySlug(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}

/**
 * Dice-key pick: one random variation, returned as a deep-link pair.
 * Pure client-side fun — called from click handlers only, never during render,
 * so SSR/hydration stay deterministic.
 */
export function getRandomVariation(): { recipeSlug: string; variationSlug: string } {
  const recipe = RECIPES[Math.floor(Math.random() * RECIPES.length)];
  const variation = recipe.variations[Math.floor(Math.random() * recipe.variations.length)];
  return { recipeSlug: recipe.slug, variationSlug: variation.slug };
}

export function getIngredient(id: string): Ingredient | undefined {
  return INGREDIENTS.find((i) => i.id === id);
}

/**
 * Reading-time estimate for an article, in whole minutes (min 1).
 * ~200 words per minute for both fa and en; rounds UP so an estimate
 * never undercuts the actual read.
 */
export function getReadingMinutes(article: Article, lang: Lang): number {
  const body = lang === "fa" ? article.body_fa : article.body_en;
  const words = body.join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Stable content stats (used by the foundation data check + future dashboards). */
export function getDataStats() {
  return {
    families: RECIPES.length,
    variations: RECIPES.reduce((n, r) => n + r.variations.length, 0),
    articles: ARTICLES.length,
    ingredients: INGREDIENTS.length,
    worlds: VERTICALS.length,
  };
}

/* ------------------------------------------------------------------ */
/* Formula math (baker's percentages → grams)                          */
/* ------------------------------------------------------------------ */

/** Total dough weight the formula targets, in grams. */
export function formulaTotalG(formula: Formula): number {
  return formula.target.pieces * formula.target.weight_per_piece_g;
}

/** Flour weight (total of all is_flour items' baker's pct = 100) in grams. */
export function formulaFlourG(formula: Formula): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (formulaTotalG(formula) * 100) / totalPct;
}

/** Grams for a single formula item, derived from its baker's percentage. */
export function itemGrams(formula: Formula, itemBakersPct: number): number {
  return (formulaFlourG(formula) * itemBakersPct) / 100;
}

/** Hydration % of a formula (sum of is_water items). */
export function formulaHydration(formula: Formula): number {
  return formula.items
    .filter((i) => i.is_water)
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/** Salt % of a formula (all items whose ingredient is a salt). */
export function formulaSalt(formula: Formula): number {
  return formula.items
    .filter((i) => getIngredient(i.ingredient)?.type === "salt")
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/**
 * Grams for every item when the FLOUR total is anchored at `flourG`.
 * (DOUGH.CALC "BY FLOUR" mode — the user dials a flour weight, everything
 * else follows the baker's percentages.)
 */
export function formulaRowsAtFlour(formula: Formula, flourG: number): number[] {
  return formula.items.map((item) => (flourG * item.bakers_pct) / 100);
}

/**
 * Flour weight that yields `totalG` of total dough for this formula.
 * (DOUGH.CALC "BY TOTAL"/"PIECES × WEIGHT" modes — invert the sum.)
 */
export function flourFromTotal(formula: Formula, totalG: number): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (totalG * 100) / totalPct;
}

/* ------------------------------------------------------------------ */
/* Search (full implementation lands with the /search page in step 7)  */
/* ------------------------------------------------------------------ */

export interface SearchHit {
  type: "recipe" | "variation" | "article";
  slug: string;
  /** recipe slug for variation hits (deep link target) */
  recipeSlug?: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
}

/** Localized registry names for tag slugs — enriches the search haystack. */
function tagSearchNames(slugs: string[]): string[] {
  return slugs.flatMap((s) => {
    const t = TAGS.find((x) => x.slug === s);
    return t ? [t.name_fa, t.name_en] : [];
  });
}

export function searchByte(query: string): SearchHit[] {
  const q = normalizeFa(query);
  if (!q) return [];
  const hits: SearchHit[] = [];

  for (const recipe of RECIPES) {
    const haystack = normalizeFa(
      [recipe.title_fa, recipe.title_en, recipe.description_fa, recipe.description_en, ...recipe.tags, ...tagSearchNames(recipe.tags)].join(" "),
    );
    if (haystack.includes(q)) {
      hits.push({
        type: "recipe",
        slug: recipe.slug,
        titleFa: recipe.title_fa,
        titleEn: recipe.title_en,
        excerptFa: recipe.description_fa,
        excerptEn: recipe.description_en,
      });
    }
    for (const variation of recipe.variations) {
      const vHay = normalizeFa(
        [variation.name_fa, variation.name_en, variation.source].join(" "),
      );
      if (vHay.includes(q)) {
        hits.push({
          type: "variation",
          slug: variation.slug,
          recipeSlug: recipe.slug,
          titleFa: `${recipe.title_fa} — ${variation.name_fa}`,
          titleEn: `${recipe.title_en} — ${variation.name_en}`,
          excerptFa: recipe.description_fa,
          excerptEn: recipe.description_en,
        });
      }
    }
  }

  for (const article of ARTICLES) {
    const haystack = normalizeFa(
      [article.title_fa, article.title_en, article.excerpt_fa, article.excerpt_en, ...article.tags, ...tagSearchNames(article.tags), ...article.body_fa, ...article.body_en].join(" "),
    );
    if (haystack.includes(q)) {
      hits.push({
        type: "article",
        slug: article.slug,
        titleFa: article.title_fa,
        titleEn: article.title_en,
        excerptFa: article.excerpt_fa,
        excerptEn: article.excerpt_en,
      });
    }
  }

  return hits;
}
```

The **second half** of the repository story is the account-side API layer (Prisma-backed). Representative complete file: `src/app/api/me/formulas/route.ts` (171 lines — GET/POST-merge/DELETE, zod-validated, newest-ts-wins upsert, BigInt boundary, defensive row deserialization) — full text:

```ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * /api/me/formulas — server copy of MY_FORMULAS.DAT (C5-2).
 *
 * GET   → SavedFormula[] (deserialized, newest ts first)
 * POST  → { mode: "merge", formulas: [...] } — newest-ts-wins upsert per key,
 *         returns the full merged list (capped at 24, newest first).
 * DELETE /api/me/formulas?key=… — remove one, returns the full list.
 *
 * Error contract (JSON): { error: "code" } — invalid_input | server_error
 */

const CAP = 24;

const anchorSchema = z
  .object({
    flourG: z.number().finite().nonnegative().optional(),
    totalG: z.number().finite().nonnegative().optional(),
    pieces: z.number().finite().nonnegative().optional(),
    pieceG: z.number().finite().nonnegative().optional(),
  })
  .partial()
  .transform((a) => ({
    ...(a.flourG !== undefined ? { flourG: a.flourG } : {}),
    ...(a.totalG !== undefined ? { totalG: a.totalG } : {}),
    ...(a.pieces !== undefined ? { pieces: a.pieces } : {}),
    ...(a.pieceG !== undefined ? { pieceG: a.pieceG } : {}),
  }));

const formulaSchema = z.object({
  key: z.string().trim().min(1).max(120),
  ts: z.number().int().nonnegative(),
  label_fa: z.string().trim().min(1).max(160),
  label_en: z.string().trim().min(1).max(160),
  mode: z.enum(["flour", "total", "pieces"]),
  pcts: z.array(z.number().finite()).min(1).max(40),
  anchor: anchorSchema,
});

const postSchema = z.object({
  mode: z.literal("merge"),
  formulas: z.array(formulaSchema).max(CAP),
});

/** Serialize one client formula into a SavedFormula row payload. */
function toRow(userId: string, f: z.infer<typeof formulaSchema>) {
  return {
    userId,
    key: f.key,
    ts: BigInt(f.ts), // epoch ms — BIGINT column
    labelsJson: JSON.stringify({ label_fa: f.label_fa, label_en: f.label_en }),
    mode: f.mode,
    pctsJson: JSON.stringify(f.pcts),
    anchorJson: JSON.stringify(f.anchor),
  };
}

/** Deserialize a DB row back into the client shape (defensive parse). */
function fromRow(row: {
  key: string;
  ts: bigint | number;
  createdAt: Date;
  labelsJson: string;
  mode: string;
  pctsJson: string;
  anchorJson: string;
}) {
  try {
    const labels = JSON.parse(row.labelsJson) as { label_fa?: unknown; label_en?: unknown };
    const pcts = JSON.parse(row.pctsJson) as unknown;
    const anchor = JSON.parse(row.anchorJson) as unknown;
    return {
      key: row.key,
      ts: Number(row.ts) || row.createdAt.getTime(),
      label_fa: typeof labels.label_fa === "string" ? labels.label_fa : row.key,
      label_en: typeof labels.label_en === "string" ? labels.label_en : row.key,
      mode: (row.mode === "flour" || row.mode === "total" || row.mode === "pieces"
        ? row.mode
        : "pieces") as "flour" | "total" | "pieces",
      pcts: Array.isArray(pcts) ? pcts.filter((p): p is number => typeof p === "number") : [],
      anchor: (typeof anchor === "object" && anchor !== null ? anchor : {}) as Record<string, number>,
    };
  } catch {
    return null; // corrupted row — skip it, never break the shelf
  }
}

async function listRows(userId: string) {
  const rows = await db.savedFormula.findMany({ where: { userId }, orderBy: { ts: "desc" } });
  return rows
    .map(fromRow)
    .filter((f): f is NonNullable<ReturnType<typeof fromRow>> => f !== null)
    .slice(0, CAP);
}

async function guard() {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

export async function GET() {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    return NextResponse.json(await listRows(userId));
  } catch (error) {
    console.error("[api/me/formulas GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    for (const f of parsed.data.formulas) {
      const existing = await db.savedFormula.findUnique({
        where: { userId_key: { userId, key: f.key } },
      });
      // newest-wins: only overwrite when the incoming save is fresher
      if (!existing || f.ts > existing.ts) {
        await db.savedFormula.upsert({
          where: { userId_key: { userId, key: f.key } },
          create: toRow(userId, f),
          update: toRow(userId, f),
        });
      }
    }
    return NextResponse.json(await listRows(userId));
  } catch (error) {
    console.error("[api/me/formulas POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const key = new URL(request.url).searchParams.get("key")?.trim();
  if (!key || key.length > 120) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await db.savedFormula.deleteMany({ where: { userId, key } });
    return NextResponse.json(await listRows(userId));
  } catch (error) {
    console.error("[api/me/formulas DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
```

Also in the API layer (not pasted for space; available on request):
- `src/app/api/me/route.ts` (79 ln) — GET profile+counts, PATCH rename (zod 2–40)
- `src/app/api/me/favorites/route.ts` (118 ln) — GET / POST `{mode:"toggle"|"remove"|"clear"|"merge"}` (per-item upsert; SQLite lacks `skipDuplicates`)
- `src/app/api/auth/register/route.ts` (69 ln) — zod register, bcrypt(10), staff bootstrap (first user OR `ADMIN_EMAILS`)
- `src/app/api/auth/[...nextauth]/route.ts` (10 ln) — `const handler = NextAuth(authOptions); export { handler as GET, handler as POST };`
- `src/app/api/route.ts` (4 ln) — scaffold leftover: `return NextResponse.json({ message: "Hello, world!" });`

## 7. The TypeScript data model

### Content model — `src/data/types.ts` (complete)

```ts
/**
 * BYTE content model — bilingual by contract.
 * Every displayable text field exists as `xxx_fa` / `xxx_en` pairs.
 * Verticals are open-ended: add a new entry to verticals.json and every
 * filter/world-card UI picks it up automatically.
 */

export type VerticalId = string; // "bakery" | "pastry" | "coffee" | "cold-bar" | ... (open)
export type ColorToken =
  | "mustard"
  | "brand"
  | "crust"
  | "leaf"
  | "olive";

export interface Vertical {
  id: VerticalId;
  name_fa: string;
  name_en: string;
  /** token from the BYTE palette — mapped to utility classes in src/lib/vertical-colors.ts */
  color: ColorToken;
  tagline_fa: string;
  tagline_en: string;
}

export interface Ingredient {
  id: string;
  name_fa: string;
  name_en: string;
  type: "flour" | "water" | "salt" | "leaven" | "fat" | "additive";
}

export interface FormulaTarget {
  pieces: number;
  weight_per_piece_g: number;
}

export interface FormulaItem {
  /** id from ingredients.json */
  ingredient: string;
  /** baker's percentage (flour = 100) */
  bakers_pct: number;
  is_flour?: boolean;
  is_water?: boolean;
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
  /** PRO tip flag — visible with a chip for now; CHANGE 7 gates it */
  is_pro_tip?: boolean;
}

export interface Variation {
  slug: string;
  name_fa: string;
  name_en: string;
  formula: Formula;
  fermentation: Fermentation;
  steps: StepBlock[];
  source: string;
}

export type Difficulty = "easy" | "medium" | "advanced";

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
}

export interface RecipeFamily {
  slug: string;
  title_fa: string;
  title_en: string;
  vertical: VerticalId;
  category: string;
  difficulty: Difficulty;
  prep_min: number;
  cook_min: number;
  description_fa: string;
  description_en: string;
  /** multi-paragraph editorial story */
  story_fa: string[];
  story_en: string[];
  image: string;
  /** tag slugs referencing the tags.json registry */
  tags: string[];
  /** home page hero pick (optional) */
  featured?: boolean;
  variations: Variation[];
  /** related_content triple — sibling recipe family slugs */
  related_recipe_ids: string[];
  /** article slugs from articles.json */
  related_article_ids: string[];
  /** product slugs from products.json */
  related_product_ids: string[];
}

export interface Article {
  slug: string;
  title_fa: string;
  title_en: string;
  excerpt_fa: string;
  excerpt_en: string;
  /** multi-paragraph editorial body */
  body_fa: string[];
  body_en: string[];
  cover: string;
  vertical: VerticalId;
  /** tag slugs referencing the tags.json registry */
  tags: string[];
  /** related_content triple — recipe family slugs */
  related_recipe_ids: string[];
  /** sibling note slugs */
  related_article_ids: string[];
  /** product slugs from products.json */
  related_product_ids: string[];
  publish_date: string; // ISO
}

/**
 * PANTRY product — minimal commerce surface (display only; checkout is
 * NOT in scope). Public pages show only docs with published: true.
 */
export interface Product {
  slug: string;
  name_fa: string;
  name_en: string;
  blurb_fa: string;
  blurb_en: string;
  /** display strings — localized prices are editorial, not computed */
  price_fa?: string;
  price_en?: string;
  image?: string;
  vertical?: VerticalId;
  published: boolean;
  /** tag slugs referencing the tags.json registry */
  tags: string[];
  /** related_content triple */
  related_recipe_ids: string[];
  related_article_ids: string[];
  related_product_ids: string[];
}
```

### Account model — `prisma/schema.prisma` (complete)

```prisma
// BYTE — CHANGE 5 schema (Task C5-1)
// Full rewrite of the placeholder User/Post demo.
//
// Notes:
// - SQLite has no JSON primitive in Prisma, so structured payloads
//   (labels / percentages / anchors) are stored as serialized String
//   columns (`*Json`) and (de)serialized in the API layer.
// - `role` is a plain string enum kept as text: "user" | "staff".
// - Comments default to "published" (Decision B) and can be hidden
//   by staff moderation later (C5-4).

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  name         String?
  passwordHash String?
  role         String   @default("user") // "user" | "staff"
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  favorites Favorite[]
  formulas  SavedFormula[]
  comments  Comment[]

  @@index([role])
}

/// Server-side mirror of the client favorites (byte:favs) — synced/migrated in C5-2.
model Favorite {
  id          String   @id @default(cuid())
  userId      String
  contentType String // "recipe" | "product" | "article"
  contentId   String
  createdAt   DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, contentType, contentId])
  @@index([userId])
}

/// Cloud copy of MY_FORMULAS (byte:my_formulas) — migrate-on-login in C5-2.
model SavedFormula {
  id         String   @id @default(cuid())
  userId     String
  key        String // stable id, mirrors client-side formula key ("recipe/variation")
  ts         BigInt // client save epoch (ms) — newest-wins merge on sync (ms needs BIGINT)
  labelsJson String // { label_fa, label_en }
  mode       String // "pieces" | "total" | "flour"
  pctsJson   String // [{ id, label_fa, label_en, pct, kind }]
  anchorJson String // { target, value } anchor of the active mode
  createdAt  DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, key])
  @@index([userId])
}

/// Comments on variations ("variation") and articles ("article") — C5-3.
model Comment {
  id          String   @id @default(cuid())
  text        String
  authorId    String
  contentType String // "variation" | "article"
  contentId   String
  status      String   @default("published") // Decision B: publish-now; staff can hide
  createdAt   DateTime @default(now())

  user User @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@index([contentType, contentId, status])
  @@index([authorId])
}
```

## 8. ONE sample seed recipe — `src/data/recipes.json`, family 1 of 3 (complete, verbatim)

Seed file sizes: **recipes.json = 3 families / 6 variations / 39 step blocks (12 timers, 3 PRO tips)** · articles.json = 3 (18 body paragraphs total) · products.json = 4 · tags.json = 17 · ingredients.json = 10 · verticals.json = 4 · ui.json = 1 big bilingual strings object (~814 lines).

```json
[
  {
    "slug": "napoletana-pizza",
    "title_fa": "پیتزای ناپولیتانا",
    "title_en": "Napoletana Pizza",
    "vertical": "bakery",
    "category": "pizza",
    "difficulty": "medium",
    "prep_min": 45,
    "cook_min": 2,
    "description_fa": "خمیر ناپلی با تخمیر بلند، لبه‌ی پفکی معروف و قلبی نرم و کشسان؛ همان پیتزایی که در ناپل روی آتش چوب در ۹۰ ثانیه پخته می‌شود.",
    "description_en": "Napoletana dough with long fermentation, the famous puffy cornicione and a soft, elastic heart — the pizza Naples bakes in 90 seconds over wood fire.",
    "story_fa": [
      "در ناپل، پیتزا یک غذا نیست؛ یک قرارداد اجتماعی است. از سال ۱۸۸۹ که رافائله اسپوزیتو پیتزا مارگاریتا را به نام ملکه ایتالیا تقدیم کرد، این خمیر ساده تبدیل به هویت یک شهر شد. انجمن واقعی پیتزای ناپولیتانا (AVPN) بعدها قواعدی مکتوب کرد که مشخص می‌کند چه چیزی حق دارد اسم «ناپولیتانا» را یدک بکشد: آرد ۰۰، آب، نمک، مخمر اندک و هیچ چیز دیگر.",
      "آنچه این خانواده از دستورها را برای ما جالب می‌کند، اقتصاد شدید مواد اولیه است: پنج ماده، نه بیشتر. تمام تفاوتِ نتیجه در سه عدد خلاصه می‌شود — درصد آب، طول تخمیر و حرارت فر. به همین دلیل پیتزای ناپولیتانا بهترین درس عملی «درصد نانوا» برای آشپزخانه‌ی خانگی است.",
      "سه روایت رسمی این‌جا جمع شده‌اند: نسخه‌ی سنتی AVPN، نسخه‌ای با آبیِ بیشتر برای دست‌های خانگی، و نسخه‌ی تخمیر سرد چهل‌وهشت ساعته که طعم را جای دیگر می‌برد. هر سه یک هدف دارند: لبه‌ای که آفتاب‌سوخته است، وسطی که اشک نمی‌ریزد، و عطری که از راه می‌رسد."
    ],
    "story_en": [
      "In Naples, pizza is not a dish — it is a social contract. Since 1889, when Raffaele Esposito presented the Margherita to Italy's queen, this simple dough has been the identity of a city. The Associazione Verace Pizza Napoletana (AVPN) later wrote the rules that decide what may call itself \"Napoletana\": 00 flour, water, salt, a whisper of yeast, and nothing else.",
      "What makes this recipe family fascinating is the radical economy of ingredients: five components, no more. Every difference in the result collapses into three numbers — hydration, fermentation length, and oven heat. That is why Napoletana is the best hands-on lesson in baker's percentages a home kitchen can get.",
      "Three official readings live here: the traditional AVPN method, a higher-hydration version built for home hands, and a 48-hour cold fermentation that moves the flavor somewhere else entirely. All three chase the same target: a cornicione charred like a summer sky, a center that never weeps, and an aroma that arrives before the plate."
    ],
    "image": "/img/napoletana-pizza.svg",
    "tags": [
      "pizza",
      "italian",
      "dough",
      "wood-oven"
    ],
    "featured": true,
    "variations": [
      {
        "slug": "avpn-traditional",
        "name_fa": "سنتی AVPN",
        "name_en": "AVPN Traditional",
        "formula": {
          "target": {
            "pieces": 6,
            "weight_per_piece_g": 250
          },
          "items": [
            {
              "ingredient": "farina-00",
              "bakers_pct": 100,
              "is_flour": true
            },
            {
              "ingredient": "water",
              "bakers_pct": 60,
              "is_water": true
            },
            {
              "ingredient": "sea-salt",
              "bakers_pct": 2.8
            },
            {
              "ingredient": "fresh-yeast",
              "bakers_pct": 0.3
            }
          ]
        },
        "fermentation": {
          "time_h": 8,
          "temp_c": 22,
          "type": "room"
        },
        "source": "AVPN Disciplinare, Naples",
        "steps": [
          {
            "text_fa": "آب و نمک را حل کنید؛ یک‌دهم آرد را اضافه و هم بزنید تا دوغی یکدست شود.",
            "text_en": "Dissolve the salt in the water; add a tenth of the flour and whisk into a smooth slurry."
          },
          {
            "text_fa": "مخمر را در کمی آب حل کرده و به مایه اضافه کنید.",
            "text_en": "Dissolve the yeast in a little of the water and add to the mix."
          },
          {
            "text_fa": "بقیه آرد را در سه مرحله اضافه کنید و هر بار تا حل‌شدن کامل هم بزنید؛ ورز دادن سنگین ممنوع است.",
            "text_en": "Add the remaining flour in three additions, stirring until homogenous each time — no heavy kneading."
          },
          {
            "text_fa": "خمیر را ۲۰ دقیقه استراحت دهید (خودخوری)، سپس ۱۰ دقیقه با چنگک دوختن (تغییر جهت هر ۱۰ ثانیه) تا سطح صاف شود.",
            "text_en": "Rest 20 minutes (autolyse), then knead 10 minutes with the pinch-and-fold method, turning the bowl every 10 seconds, until the surface is smooth.",
            "timer_min": 20
          },
          {
            "text_fa": "اولین رسیدن: ۲ ساعت در دمای اتاق، زیر پوشش نم‌دار.",
            "text_en": "First rise: 2 hours at room temperature under a damp cover.",
            "timer_min": 120
          },
          {
            "text_fa": "خمیر را به ۶ گوی ۲۵۰ گرمی تقسیم کنید؛ در جعبه‌ی بسته ۴ تا ۶ ساعت دومین رسیدن را بدهید.",
            "text_en": "Divide into six 250 g balls; proof 4–6 more hours in a closed box."
          },
          {
            "text_fa": "با دست و بدون وردنه باز کنید؛ مرکز نازک (۳ میلی‌متر) و لبه ۱ تا ۲ سانتی‌متر باقی بماند.",
            "text_en": "Open by hand only — never a rolling pin: 3 mm center, 1–2 cm raised border.",
            "is_pro_tip": true
          },
          {
            "text_fa": "روی سنگ داغ با حداکثر حرارت (۴۵۰ تا ۴۸۵ درجه) ۶۰ تا ۹۰ ثانیه با چرخش بپزید.",
            "text_en": "Launch onto a screaming-hot stone (450–485°C) and bake 60–90 seconds, turning once."
          }
        ]
      },
      {
        "slug": "65-hydration",
        "name_fa": "هیدراتاسیون ۶۵٪",
        "name_en": "65% Hydration",
        "formula": {
          "target": {
            "pieces": 4,
            "weight_per_piece_g": 260
          },
          "items": [
            {
              "ingredient": "farina-00",
              "bakers_pct": 100,
              "is_flour": true
            },
            {
              "ingredient": "water",
              "bakers_pct": 65,
              "is_water": true
            },
            {
              "ingredient": "sea-salt",
              "bakers_pct": 2.8
            },
            {
              "ingredient": "fresh-yeast",
              "bakers_pct": 0.4
            }
          ]
        },
        "fermentation": {
          "time_h": 6,
          "temp_c": 24,
          "type": "room"
        },
        "source": "BYTE test kitchen",
        "steps": [
          {
            "text_fa": "مثل نسخه سنتی مخلوط کنید؛ خمیر نرم‌تر و چسبنده‌تر خواهد بود — طبیعی است.",
            "text_en": "Mix as in the traditional version; the dough will be softer and stickier — that is expected."
          },
          {
            "text_fa": "در طول ۲ ساعت اول، هر ۴۰ دقیقه یک «تاخواژ» (چرخاندن خمیر از چهار طرف) انجام دهید.",
            "text_en": "During the first 2 hours, perform a coil fold every 40 minutes (four stretches, quarter turns)."
          },
          {
            "text_fa": "پس از دو برابر شدن، به ۴ گوی ۲۶۰ گرمی تقسیم کنید.",
            "text_en": "Once visibly puffed, divide into four 260 g balls."
          },
          {
            "text_fa": "گوی‌ها را ۳ تا ۴ ساعت در جعبه‌ی بسته بگذارید تا سطحشان براق و پر از حباب شود.",
            "text_en": "Proof the balls 3–4 hours in a closed box until glossy and bubbly."
          },
          {
            "text_fa": "روی دستِ آردشده از مرکز به بیرون باز کنید؛ خمیر را با نیروی جاذبه کار دهید نه فشار انگشتان.",
            "text_en": "Open on a well-floured hand from the center outward — let gravity work, not fingertips.",
            "is_pro_tip": true
          },
          {
            "text_fa": "با پارچین روی سنگ داغ بپزید؛ به‌خاطر آب بیشتر، ۱۰ تا ۱۵ ثانیه بیشتر زمان می‌خواهد.",
            "text_en": "Bake with the peel on a hot stone; the extra water buys 10–15 extra seconds."
          }
        ]
      },
      {
        "slug": "48h-cold",
        "name_fa": "تخمیر سرد ۴۸ ساعته",
        "name_en": "48h Cold Fermentation",
        "formula": {
          "target": {
            "pieces": 6,
            "weight_per_piece_g": 250
          },
          "items": [
            {
              "ingredient": "farina-00",
              "bakers_pct": 100,
              "is_flour": true
            },
            {
              "ingredient": "water",
              "bakers_pct": 63,
              "is_water": true
            },
            {
              "ingredient": "sea-salt",
              "bakers_pct": 2.8
            },
            {
              "ingredient": "dry-yeast",
              "bakers_pct": 0.12
            }
          ]
        },
        "fermentation": {
          "time_h": 48,
          "temp_c": 4,
          "type": "cold"
        },
        "source": "BYTE test kitchen",
        "steps": [
          {
            "text_fa": "با مخمر خیلی کم مخلوط کنید؛ هدف کندی است، نه سرعت.",
            "text_en": "Mix with the tiny yeast dose — the goal is slowness, not speed."
          },
          {
            "text_fa": "۱ ساعت در دمای اتاق استراحت دهید تا شروع فعالیت را ببینید.",
            "text_en": "Rest 1 hour at room temperature to wake the dough up.",
            "timer_min": 60
          },
          {
            "text_fa": "گوی‌ها را بگیرید و بلافاصله در جعبه‌ی دربسته به یخچال بگذارید: ۴۸ ساعت، ۴ درجه.",
            "text_en": "Ball immediately and box, lidded, straight into the fridge: 48 hours at 4°C."
          },
          {
            "text_fa": "پس از ۴۸ ساعت، جعبه را ۳ ساعت قبل از پخت بیرون بیاورید تا خمیر به دمای اتاق برسد و شل شود.",
            "text_en": "Pull the box 3 hours before baking so the dough warms and relaxes.",
            "timer_min": 180
          },
          {
            "text_fa": "خمیر باید حباب‌های درشت زیر سطح داشته باشد و عطر لبنی و کمی الکلی بدهد.",
            "text_en": "Look for large bubbles under the surface and a dairy, faintly boozy aroma.",
            "is_pro_tip": true
          },
          {
            "text_fa": "با ملایمت باز کنید؛ گازهای ۲ روزه آسان فرار می‌کنند. پخت مثل همیشه: حداکثر حرارت، کمتر از ۹۰ ثانیه.",
            "text_en": "Open gently — two days of gas escapes easily. Bake as always: max heat, under 90 seconds."
          }
        ]
      }
    ],
    "related_recipe_ids": [],
    "related_article_ids": [
      "what-is-hydration",
      "flour-guide",
      "cold-fermentation"
    ],
    "related_product_ids": []
  },
  { "…": "barbari-bread (2 variations) and focaccia (1 variation) follow with the identical shape — omitted here only to keep ONE sample as requested" }
]
```

## 9. The formula / hydration calculation logic

All of it lives in the repository file (`src/data/index.ts`, section "Formula math (baker's percentages → grams)" — pasted verbatim in item 6). The calculator screen (`src/screens/dough-calculator-screen.tsx`, 743 lines) consumes these helpers; its own logic is anchor-state management (three modes: `pieces × weight` / `by total` / `by flour`), live recompute via `flourFromTotal` / `formulaRowsAtFlour`, and hydration display via `formulaHydration`. There is **no** preferment math, **no** liquid-factor adjustment, **no** total-hydration-vs-water distinction — the model is plain baker's-% where flour = 100.

```ts
// — verbatim from src/data/index.ts —
export function formulaTotalG(formula: Formula): number {
  return formula.target.pieces * formula.target.weight_per_piece_g;
}

export function formulaFlourG(formula: Formula): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (formulaTotalG(formula) * 100) / totalPct;
}

export function itemGrams(formula: Formula, itemBakersPct: number): number {
  return (formulaFlourG(formula) * itemBakersPct) / 100;
}

export function formulaHydration(formula: Formula): number {
  return formula.items
    .filter((i) => i.is_water)
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

export function formulaSalt(formula: Formula): number {
  return formula.items
    .filter((i) => getIngredient(i.ingredient)?.type === "salt")
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

export function formulaRowsAtFlour(formula: Formula, flourG: number): number[] {
  return formula.items.map((item) => (flourG * item.bakers_pct) / 100);
}

export function flourFromTotal(formula: Formula, totalG: number): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (totalG * 100) / totalPct;
}
```

## 10. The auto-publish / status flow — HONEST ANSWER: there is no pipeline

What exists is exactly two status primitives:

**a) `Product.published` boolean** — filtered at the repository getters:
```ts
// src/data/index.ts — the ONLY place "published" is enforced for content
export function getProducts(vertical?: string): Product[] {
  const list = vertical ? PRODUCTS.filter((p) => p.vertical === vertical) : [...PRODUCTS];
  return list.filter((p) => p.published);
}
// getTaggables() likewise: products: PRODUCTS.filter((p) => p.published && p.tags.includes(slug))
```
Note the asymmetry: **recipes and articles have no `published` field at all** — they are always visible. `getTagUsage()` deliberately counts unpublished products for a future admin delete-warning that doesn't exist yet.

**b) `Comment.status` default `"published"`** (Prisma schema, quoted in item 7) — designed for hide/unhide moderation in the unbuilt C5-4. No API touches it today.

There is no draft→review→publish state machine, no scheduled publishing, no rebuild/ISR step, no admin trigger. "Auto-publish pipeline": **missing**, as flagged in Part 2.
