"use client";

import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { SessionProvider } from "next-auth/react";
import { LanguageProvider } from "@/context/language-context";
import { FavoritesProvider } from "@/context/favorites-context";
import { getRandomVariation } from "@/data";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { AccountSync } from "@/components/system/account-sync";

/* ------------------------------------------------------------------ */
/* ROUTE-LEVEL CODE SPLITTING (R1-4).                                   */
/* Every screen is a lazy chunk — first paint only downloads the shell  */
/* + the current route's screen, not all 17 (dough-calculator alone is  */
/* ~740 lines). Header/footer chrome stays eager.                       */
/* Named exports → map each module to { default: ... } for React.lazy.  */
/* ------------------------------------------------------------------ */
const HomeScreen = lazy(() => import("@/screens/home-screen").then((m) => ({ default: m.HomeScreen })));
const RecipesScreen = lazy(() => import("@/screens/recipes-screen").then((m) => ({ default: m.RecipesScreen })));
const RecipeFamilyScreen = lazy(() => import("@/screens/recipe-family-screen").then((m) => ({ default: m.RecipeFamilyScreen })));
const VariationScreen = lazy(() => import("@/screens/variation-screen").then((m) => ({ default: m.VariationScreen })));
const LogScreen = lazy(() => import("@/screens/log-screen").then((m) => ({ default: m.LogScreen })));
const ArticleScreen = lazy(() => import("@/screens/article-screen").then((m) => ({ default: m.ArticleScreen })));
const TagsScreen = lazy(() => import("@/screens/tags-screen").then((m) => ({ default: m.TagsScreen })));
const SearchScreen = lazy(() => import("@/screens/search-screen").then((m) => ({ default: m.SearchScreen })));
const FavoritesScreen = lazy(() => import("@/screens/favorites-screen").then((m) => ({ default: m.FavoritesScreen })));
const ToolsScreen = lazy(() => import("@/screens/tools-screen").then((m) => ({ default: m.ToolsScreen })));
const DoughCalculatorScreen = lazy(() => import("@/screens/dough-calculator-screen").then((m) => ({ default: m.DoughCalculatorScreen })));
const ShopScreen = lazy(() => import("@/screens/shop-screen").then((m) => ({ default: m.ShopScreen })));
const AboutScreen = lazy(() => import("@/screens/about-screen").then((m) => ({ default: m.AboutScreen })));
const ContactScreen = lazy(() => import("@/screens/contact-screen").then((m) => ({ default: m.ContactScreen })));
const AuthScreen = lazy(() => import("@/screens/auth-screen").then((m) => ({ default: m.AuthScreen })));
const MeScreen = lazy(() => import("@/screens/me-screen").then((m) => ({ default: m.MeScreen })));
const ConstructionScreen = lazy(() => import("@/screens/construction-screen").then((m) => ({ default: m.ConstructionScreen })));

/** On-brand route placeholder shown while a lazy screen chunk loads. */
function RouteFallback() {
  return (
    <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
      <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
        LOADING…
      </p>
    </div>
  );
}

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
        <Suspense fallback={<RouteFallback />}>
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
            {/* /foundation unregistered in R1-3 (dev harness; file kept at
                src/screens/foundation-screen.tsx) — falls through to *. */}
            <Route path="*" element={<ConstructionScreen />} />
          </Routes>
        </Suspense>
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
