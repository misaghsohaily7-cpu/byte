import type { Metadata } from "next";
import { UI } from "@/data";
import { ToolsScreen } from "@/screens/tools-screen";
import { buildBreadcrumbJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";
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
  return buildPageMetadata({
    title: "آزمایشگاه بایت — BYTE LAB",
    description: ui.sub_fa ?? ui.sub_en,
    fallbackDescription:
      "مجموعه ماشین‌حساب‌های تخصصی آشپزی و نانوایی بایت: درصد نانوایی، هیدراتاسیون، زمان‌بندی تخمیر، تبدیل واحدها و دم‌آوری قهوه.",
    canonical: "/tools",
  });
}

export default async function ToolsPage() {
  const ui = UI.tools as Record<string, string>;
  const [policy, viewer] = await Promise.all([getClubPolicy(), resolveViewer()]);
  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "آزمایشگاه بایت — BYTE LAB",
    description: ui.sub_fa ?? ui.sub_en ?? "",
    url: "/tools",
    baseUrl: "https://byte.food",
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: ui.title_fa, url: "/tools" },
    ],
    "https://byte.food",
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <ToolsScreen toolPolicies={policy.tools} featurePolicies={policy.features} accessLevel={viewer.accessLevel} />
    </>
  );
}
