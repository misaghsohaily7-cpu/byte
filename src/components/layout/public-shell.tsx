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
import dynamic from "next/dynamic";
import { SkipToContent } from "@/components/layout/skip-to-content";
import { SitePreloader } from "@/components/system/site-preloader";
import { KeyShortcuts } from "@/components/system/key-shortcuts";
import { TabTitleSync } from "@/components/system/tab-title";
import { Header } from "@/components/layout/header";
import { AccountSync } from "@/components/system/account-sync";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { BottomNav } from "@/components/layout/bottom-nav";
import { VerticalThemeSync } from "@/components/layout/vertical-theme-sync";
import { MotionRoot } from "@/components/motion/motion-root";
import { AdSlot } from "@/components/ads/ad-slot";
import { SponsorStrip } from "@/components/ads/sponsor-strip";
import { SeasonalThemeLayer } from "@/components/layout/seasonal-theme-layer";
import { TopAnnouncement } from "@/components/layout/top-announcement";
import type { PublicAssistantConfig } from "@/lib/assistant/config";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import type { PublicSponsor } from "@/lib/sponsors";
import { DEFAULT_SITE_CONFIG, type SiteConfig } from "@/lib/site-config";
import { buildOrganizationJsonLd, buildWebSiteJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";

const ByteAssistantWidget = dynamic(() =>
  import("@/components/assistant/byte-assistant-widget").then((m) => m.ByteAssistantWidget),
);

/** Canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

export function PublicShell({
  children,
  topAd = null,
  footerSponsors = [],
  siteConfig = DEFAULT_SITE_CONFIG,
  assistantConfig = null,
}: {
  children: React.ReactNode;
  topAd?: PublicAdBanner | null;
  footerSponsors?: PublicSponsor[];
  siteConfig?: SiteConfig;
  assistantConfig?: PublicAssistantConfig | null;
}) {
  const seasonalAttr =
    siteConfig.seasonal?.theme && siteConfig.seasonal.theme !== "none"
      ? siteConfig.seasonal.theme
      : undefined;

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
      <div
        data-seasonal={seasonalAttr}
        className="public-shell flex min-h-screen max-w-full flex-col overflow-x-clip bg-cream text-ink transition-colors duration-300"
      >
        <SkipToContent />
        <SitePreloader />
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
        <SeasonalThemeLayer seasonal={siteConfig.seasonal} />
        <TopAnnouncement announcement={siteConfig.announcement} />
        <Header
          discovery={siteConfig.discovery}
          occasionSpotlight={siteConfig.occasionSpotlight}
        />
        <AdSlot slot="top_leaderboard" ad={topAd} />
        {/* invisible: one-time sign-in sync for MY_FORMULAS.DAT */}
        <AccountSync />
        <main id="byte-main" tabIndex={-1} className="flex min-w-0 max-w-full flex-1 flex-col outline-none">
          {children}
        </main>
        <SponsorStrip sponsors={footerSponsors} variant="footer" />
        <Footer footerConfig={siteConfig.footer} />
        {assistantConfig?.enabled && <ByteAssistantWidget initialConfig={assistantConfig} />}
        <BackToTop />
        {/* R6 STEP C — the phone key deck (mobile only, docks on scroll) */}
        <BottomNav />
        {/* Browser-native hero entrances and scroll reveals. */}
        <MotionRoot />
      </div>
    </>
  );
}
