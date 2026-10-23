import { catalogSnapshot } from "@/data/catalog-snapshot";
import { ContentProvider } from "@/data/client";
import { buildSiteSnapshot } from "@/lib/site-content";
import { PublicShell } from "@/components/layout/public-shell";

/**
 * (site) route-group layout — R4a.
 *
 * Carries what the root layout used to carry for every route before the
 * admin existed: the ONE content snapshot round-trip (ISR-baked by each
 * page's revalidate: 60) + the full public chrome via <PublicShell>.
 *
 * URLs are unchanged (route groups don't affect paths) — this is a pure
 * shell restructure so /admin can opt out of the retro chrome entirely.
 *
 * R5b Phase 3 — BYTE CLUB gating: the flag lives in the Setting table.
 * While OFF (default) the layout takes the EXACT pre-gating path — no
 * session read, snapshot byte-identical, ISR untouched. While ON the
 * layout resolves the viewer (server-side authorization — the data
 * layer strips gated fields before anything reaches the browser) and
 * the route renders per-request; a flip fires the revalidate sweep.
 */
export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // R3-M Step 3: content lives in PostgreSQL. ONE snapshot round-trip per
  // render (baked into ISR by revalidate: 60) feeds every client screen.
  // R5b Phase 3: the gating-aware builder (OFF = pre-Club path, ON =
  // viewer-resolved, server-sanitized snapshot).
  const content = await buildSiteSnapshot();
  return (
    <ContentProvider content={catalogSnapshot(content)}>
      <PublicShell>{children}</PublicShell>
    </ContentProvider>
  );
}
