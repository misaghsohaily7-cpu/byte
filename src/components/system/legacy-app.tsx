"use client";

import { Suspense, useEffect, useSyncExternalStore } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { legacyRoutes } from "@/components/system/legacy-router";

/**
 * Legacy shell wrapper (R2 strangler-fig shim).
 *
 * OWNERSHIP MODEL — Next owns the URL, react-router follows:
 * one module-level router is created lazily on the client and then
 * DRIVEN by an effect that mirrors Next's pathname+search into it.
 * This kills two races found in QA:
 *   1. Mount-order race: on server-page → legacy navigations a fresh
 *      BrowserRouter read window.location BEFORE Next pushed history
 *      (content rendered one navigation behind).
 *   2. Transition holds: suspending inside Next's transition kept the
 *      previous route's tree alive (zombie routers).
 * react-router's own in-app Links still work natively (they push the
 * real URL); the next Next navigation re-syncs the router. No
 * next/dynamic(ssr:false): nothing suspends inside Next's transition —
 * lazy screens suspend in the router's OWN boundary (LOADING…).
 *
 * Hydration gate = useSyncExternalStore (server snapshot null, client
 * the cached router): the SSR HTML and the hydration pass render the
 * cream shell, then the router mounts — lint-clean, no refs-in-render,
 * no setState-in-effect.
 */

const emptySubscribe = () => () => {};

let clientRouter: ReturnType<typeof createBrowserRouter> | null = null;
function getOrCreateRouter() {
  if (!clientRouter) {
    clientRouter = createBrowserRouter(legacyRoutes, { window });
  }
  return clientRouter;
}

function useRouter(): ReturnType<typeof createBrowserRouter> | null {
  return useSyncExternalStore(
    emptySubscribe,
    getOrCreateRouter, // client: cached singleton (stable reference)
    () => null, // server + hydration pass: no router yet
  );
}

export function LegacyApp() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const nextUrl = `${pathname}?${searchParams.toString()}`;

  useEffect(() => {
    if (!router) return;
    const rr = router.state.location;
    if (`${rr.pathname}${rr.search}` !== nextUrl) {
      // Next navigated (history already pushed) → make react-router follow.
      router.navigate(nextUrl, { replace: true });
    }
  }, [router, nextUrl]);

  if (!router) {
    return <div className="flex-1 bg-cream" aria-hidden />;
  }
  return (
    <Suspense fallback={<div className="flex-1 bg-cream" aria-hidden />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}
