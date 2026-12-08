import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCalculator } from "@/lib/tools/calculator-registry";
import { buildCalcPayload } from "@/lib/tools/calc-payload";
import { CalculatorEngine } from "@/components/retro/calculator-engine";
import { UI } from "@/data";
import { buildBreadcrumbJsonLd, buildWebApplicationJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, normalizeMetaDescription } from "@/lib/seo/metadata";
import { canUseTool, getClubPolicy, getToolPolicy } from "@/lib/club-policy";
import { resolveViewer } from "@/lib/membership";
import { ToolAccessGate } from "@/components/club/tool-access-gate";
import { ToolRelatedContent } from "@/components/retro/tool-related-content";
import { suggestContentForTool } from "@/lib/content-graph";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { buildSiteShellSnapshot } from "@/lib/site-content";

/**
 * /tools/[slug] — MEGA P3: the ONE calculator route. Every entry of the
 * CALCULATOR REGISTRY (src/lib/tools/calculator-registry.ts) resolves here:
 * unknown slug → 404, "soon" entry → 404 (hub renders it disabled), live
 * entry → shared CalculatorEngine with its server payload (DB rows are only
 * fetched for selection shapes that need them — flat preset tools ship
 * zero queries). ?v=<recipe>/<variation> deep links pre-select inside the
 * engine; /tools/dough 307s here (see ../dough/page.tsx).
 */
/** Calculator payloads can vary by membership; never statically cache them. */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (slug === "dough") return { title: "BYTE LAB" }; // redirects — metadata unused
  const def = getCalculator(slug);
  if (!def || def.status !== "live") notFound();
  return buildPageMetadata({
    title: `${def.nameFa} | ${def.metaEn}`,
    description: def.descFa,
    fallbackDescription: def.descEn,
    canonical: `/tools/${def.slug}`,
  });
}

const LOADING_FALLBACK = (
  <div
    role="status"
    aria-live="polite"
    className="flex flex-1 items-center justify-center py-24"
  >
    <p
      dir="ltr"
      className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft"
    >
      LOADING…
    </p>
  </div>
);

export default async function CalculatorPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  /* safety net: the static /tools/dough stub normally answers first */
  if (slug === "dough") redirect("/tools/bread-scaler");

  const def = getCalculator(slug);
  if (!def || def.status !== "live") notFound();

  const [policy, viewer, shellSnapshot, allPlaylists] = await Promise.all([
    getClubPolicy(),
    resolveViewer(),
    buildSiteShellSnapshot(),
    listPublicPlaylists(),
  ]);
  const access = getToolPolicy(policy, def.slug);
  if (access.status !== "active" || !access.usageEnabled || !canUseTool(policy, def.slug, viewer.accessLevel, viewer.entitlementSnapshot)) {
    return <ToolAccessGate policy={access} title={def.nameFa} />;
  }

  const [payload] = await Promise.all([buildCalcPayload(def)]);
  const relatedContent = suggestContentForTool({
    toolSlug: def.slug,
    toolVertical: def.vertical,
    allRecipes: shellSnapshot.recipes,
    allArticles: shellSnapshot.articles,
    allPlaylists,
    max: 3,
  });
  const ui = UI.tools as Record<string, string>;
  const appLd = buildWebApplicationJsonLd({
    name: `${def.nameFa} | ${def.metaEn}`,
    alternateName: def.nameEn,
    description: normalizeMetaDescription(def.descFa, def.descEn),
    url: `/tools/${def.slug}`,
    baseUrl: "https://byte.food",
    isFree: access.minAccessLevel === "public",
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: ui.title_fa, url: "/tools" },
      { name: def.nameFa, url: `/tools/${def.slug}` },
    ],
    "https://byte.food",
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(appLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <Suspense fallback={LOADING_FALLBACK}>
        <CalculatorEngine def={def} payload={payload} />
      </Suspense>
      <ToolRelatedContent
        recipes={relatedContent.recipes}
        articles={relatedContent.articles}
        playlists={relatedContent.playlists}
      />
    </>
  );
}
