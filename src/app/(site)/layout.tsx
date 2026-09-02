import { ContentProvider } from "@/data/client";
import { buildContentSnapshot } from "@/data";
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
 */
export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // R3-M Step 3: content lives in PostgreSQL. ONE snapshot round-trip per
  // render (baked into ISR by revalidate: 60) feeds every client screen.
  const content = await buildContentSnapshot();
  return (
    <ContentProvider content={content}>
      <PublicShell>{children}</PublicShell>
    </ContentProvider>
  );
}
