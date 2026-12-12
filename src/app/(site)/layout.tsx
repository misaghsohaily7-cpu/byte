import { ContentProvider } from "@/data/client";
import { getPublicAssistantConfig } from "@/lib/assistant/config";
import { buildPublicSiteShellSnapshot } from "@/lib/site-content";
import { listActiveAdsForSlots } from "@/lib/repositories/ads";
import { getSiteConfig } from "@/lib/site-config";
import { listActiveSponsors } from "@/lib/repositories/sponsors";
import { PublicShell } from "@/components/layout/public-shell";

/**
 * (site) route-group layout — R4a.
 *
 * Carries the lightweight public-only shell snapshot (no session/headers read,
 * so public pages preserve ISR with revalidate: 60 and never leak Club/Pro
 * content) + the full public chrome via <PublicShell>. Viewer-specific gating
 * runs per-request inside detail routes (/recipes/[slug], /log/[slug], etc.).
 */
export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [content, ads, siteConfig, assistantConfig, footerSponsors] = await Promise.all([
    buildPublicSiteShellSnapshot(),
    listActiveAdsForSlots(["top_leaderboard"]).catch((error) => {
      console.error("[site-layout] listActiveAdsForSlots failed, continuing without top ad:", error);
      return { top_leaderboard: [] };
    }),
    getSiteConfig(),
    getPublicAssistantConfig(),
    listActiveSponsors("footer_bar").catch((error) => {
      console.error("[site-layout] listActiveSponsors failed, continuing without footer sponsors:", error);
      return [];
    }),
  ]);
  return (
    <ContentProvider content={content}>
      <PublicShell
        topAd={ads.top_leaderboard[0] ?? null}
        footerSponsors={footerSponsors}
        siteConfig={siteConfig}
        assistantConfig={assistantConfig}
      >
        {children}
      </PublicShell>
    </ContentProvider>
  );
}
