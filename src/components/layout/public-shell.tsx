/**
 * PublicShell — the PUBLIC site chrome wrapper (R4a).
 *
 * R4a route-group split: the root layout used to carry the whole public
 * chrome (header/footer/shortcuts) around EVERY route, which forced the
 * retro identity onto /admin too. The chrome now lives here and is mounted
 * by the (site) route group layout + the root not-found boundary — so:
 *   - public pages  → identical chrome, byte-for-byte same DOM order
 *   - /admin/*      → its own utilitarian shell (no public chrome)
 *
 * ZERO visual change for the public site — this is the same element tree
 * the root layout rendered before R4a (same order, same classes).
 */
import { Suspense } from "react";
import { SkipToContent } from "@/components/layout/skip-to-content";
import { KeyShortcuts } from "@/components/system/key-shortcuts";
import { TabTitleSync } from "@/components/system/tab-title";
import { Header } from "@/components/layout/header";
import { AccountSync } from "@/components/system/account-sync";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { BottomNav } from "@/components/layout/bottom-nav";
import { VerticalThemeSync } from "@/components/layout/vertical-theme-sync";
import { MotionRoot } from "@/components/motion/motion-root";
import { buildOrganizationJsonLd, buildWebSiteJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";

/** Canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Organization + WebSite JSON-LD — wires Knowledge Graph identity and
          /search console into sitelinks search boxes (public-site-only). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildOrganizationJsonLd(SITE_URL)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildWebSiteJsonLd(SITE_URL, "fa")) }}
      />
      <div className="public-shell flex min-h-screen flex-col bg-cream text-ink">
        <SkipToContent />
        <KeyShortcuts />
        {/* live tab-title language switch - document.title only,
            server metadata (FA) stays untouched for crawlers */}
        <TabTitleSync />
        {/* Rail F4 — mirrors ?vertical= onto <html data-vertical> so the
            whole site adapts to the active world (focus rings, accents).
            Suspense: useSearchParams bails per-request on ISR shells. */}
        <Suspense fallback={null}>
          <VerticalThemeSync />
        </Suspense>
        <Header />
        {/* invisible: one-time sign-in sync for MY_FORMULAS.DAT */}
        <AccountSync />
        <main id="byte-main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </main>
        <Footer />
        <BackToTop />
        {/* R6 STEP C — the phone key deck (mobile only, docks on scroll) */}
        <BottomNav />
        {/* Browser-native hero entrances and scroll reveals. */}
        <MotionRoot />
      </div>
    </>
  );
}
