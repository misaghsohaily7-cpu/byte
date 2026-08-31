"use client";

import { lazy, Suspense, useEffect } from "react";
import { Outlet, useParams, useLocation } from "react-router-dom";

/* ------------------------------------------------------------------ */
/* LEGACY ROUTES (R2 strangler-fig shim).                              */
/* Serves the screens that have NOT been migrated to App Router yet    */
/* (Batches C–D). Consumed by createBrowserRouter in legacy-app.tsx.   */
/* Deleted in Batch D when the last screen becomes a server page.      */
/* ------------------------------------------------------------------ */

const LogScreen = lazy(() => import("@/screens/log-screen").then((m) => ({ default: m.LogScreen })));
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

/* Already-migrated screens stay reachable for IN-router navigation
   (react-router Links inside legacy screens push into these). */
import { HomeScreen } from "@/screens/home-screen";
import { RecipesScreen } from "@/screens/recipes-screen";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";
import { VariationScreen } from "@/screens/variation-screen";
import { ArticleScreen } from "@/screens/article-screen";
import { TagsScreen } from "@/screens/tags-screen";

function RouteFallback() {
  return (
    <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
      <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
        LOADING…
      </p>
    </div>
  );
}

/** react-router pushState bypasses Next's scroll management — reset ourselves. */
function LegacyScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Migrated family screen takes the slug as a prop now. */
function FamilyRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <RecipeFamilyScreen slug={slug ?? ""} />;
}

/** Migrated variation screen takes both slugs as props now. */
function VariationRoute() {
  const { slug, variation } = useParams<{ slug: string; variation: string }>();
  return <VariationScreen slug={slug ?? ""} variation={variation ?? ""} />;
}

/** Migrated article screen takes the slug as a prop now. */
function ArticleRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <ArticleScreen slug={slug ?? ""} />;
}

/** Migrated tag screen takes the slug as a prop now. */
function TagsRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <TagsScreen slug={slug ?? ""} />;
}

function LegacyChrome() {
  return (
    <>
      <LegacyScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </>
  );
}

export const legacyRoutes = [
  {
    element: <LegacyChrome />,
    children: [
      { path: "/", element: <HomeScreen /> },
      { path: "/recipes", element: <RecipesScreen /> },
      { path: "/recipes/:slug", element: <FamilyRoute /> },
      { path: "/recipes/:slug/:variation", element: <VariationRoute /> },
      { path: "/log", element: <LogScreen /> },
      { path: "/log/:slug", element: <ArticleRoute /> },
      { path: "/tags/:slug", element: <TagsRoute /> },
      { path: "/tools", element: <ToolsScreen /> },
      { path: "/tools/dough", element: <DoughCalculatorScreen /> },
      { path: "/shop", element: <ShopScreen /> },
      { path: "/search", element: <SearchScreen /> },
      { path: "/favorites", element: <FavoritesScreen /> },
      { path: "/about", element: <AboutScreen /> },
      { path: "/contact", element: <ContactScreen /> },
      { path: "/login", element: <AuthScreen mode="login" /> },
      { path: "/register", element: <AuthScreen mode="register" /> },
      { path: "/me", element: <MeScreen /> },
      { path: "*", element: <ConstructionScreen /> },
    ],
  },
];
