import type { Metadata } from "next";
import { UI } from "@/data";
import { ToolsScreen } from "@/screens/tools-screen";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { getClubPolicy } from "@/lib/club-policy";
import { resolveViewer } from "@/lib/membership";

/**
 * /tools — BYTE LAB hub, real server route (R2 Batch C). Static shell
 * with ISR (revalidate: 60); the module grid renders from the CALCULATOR
 * REGISTRY (MEGA P3) and stays interactive after hydration (language).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.tools as Record<string, string>;
  return {
    title: "آزمایشگاه بایت — BYTE LAB",
    description: ui.sub_fa ?? ui.sub_en,
    alternates: { canonical: "/tools" },
    openGraph: {
      title: "آزمایشگاه بایت — BYTE LAB | BYTE",
      description: ui.sub_fa ?? ui.sub_en,
      url: "/tools",
    },
  };
}

export default async function ToolsPage() {
  const ui = UI.tools as Record<string, string>;
  const [policy, viewer] = await Promise.all([getClubPolicy(), resolveViewer()]);
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: ui.title_fa, url: "/tools" },
    ],
    "https://byte.food",
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <ToolsScreen toolPolicies={policy.tools} featurePolicies={policy.features} accessLevel={viewer.accessLevel} />
    </>
  );
}
