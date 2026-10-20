import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCalculator, liveCalculatorSlugs } from "@/lib/tools/calculator-registry";
import { buildCalcPayload } from "@/lib/tools/calc-payload";
import { CalculatorEngine } from "@/components/retro/calculator-engine";
import { UI } from "@/data";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /tools/[slug] — MEGA P3: the ONE calculator route. Every entry of the
 * CALCULATOR REGISTRY (src/lib/tools/calculator-registry.ts) resolves here:
 * unknown slug → 404, "soon" entry → 404 (hub renders it disabled), live
 * entry → shared CalculatorEngine with its server payload (DB rows are only
 * fetched for selection shapes that need them — flat preset tools ship
 * zero queries). ?v=<recipe>/<variation> deep links pre-select inside the
 * engine; /tools/dough 307s here (see ../dough/page.tsx).
 */
export const revalidate = 60;

/** Live slugs prerender at build (ISR 60); unknown slugs 404 dynamically. */
export function generateStaticParams() {
  return liveCalculatorSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (slug === "dough") return { title: "BYTE LAB" }; // redirects — metadata unused
  const def = getCalculator(slug);
  if (!def || def.status !== "live") return {};
  const description = `${def.descFa} ${def.descEn}`;
  return {
    title: `${def.nameFa} | ${def.metaEn}`,
    description,
    alternates: { canonical: `/tools/${def.slug}` },
    openGraph: {
      title: `${def.nameFa} | ${def.metaEn}`,
      description: def.descFa,
      url: `/tools/${def.slug}`,
    },
  };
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

  const payload = await buildCalcPayload(def);
  const ui = UI.tools as Record<string, string>;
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <Suspense fallback={LOADING_FALLBACK}>
        <CalculatorEngine def={def} payload={payload} />
      </Suspense>
    </>
  );
}
