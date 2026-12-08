import type { Metadata } from "next";
import { UI } from "@/data";
import { getClubExperience } from "@/lib/club-experience";
import { listActivePlans } from "@/lib/repositories/members";
import { ClubScreen } from "@/screens/club-screen";
import { buildBreadcrumbJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

/**
 * /club — BYTE CLUB landing (R5b Phase 4).
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.club as Record<string, string>;
  return buildPageMetadata({
    title: ui.title_fa ?? "بایت کلاب",
    description: ui.sub_fa ?? ui.sub_en,
    fallbackDescription:
      "عضویت بایت کلاب و آزمایشگاه بایت — دسترسی کامل به ماشین‌حساب‌های تخصصی، فرمول‌های پیشرفته و یادداشت‌های علمی.",
    canonical: "/club",
  });
}

export default async function ClubPage() {
  const [plans, clubExperience] = await Promise.all([
    listActivePlans(),
    getClubExperience(),
  ]);
  const ui = UI.club as Record<string, string>;
  const purchasable = plans.filter((plan) => plan.canPurchase);

  const schemaLd =
    purchasable.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "OfferCatalog",
          name: "BYTE CLUB",
          description: ui.ld_desc_fa ?? "",
          url: "https://byte.food/club",
          itemListElement: purchasable.map((plan) => ({
            "@type": "Offer",
            name: plan.nameFa,
            description: plan.interval,
            price: plan.priceAmount,
            priceCurrency: plan.currency,
            availability: "https://schema.org/InStock",
            url: "https://byte.food/club",
          })),
        }
      : buildWebPageJsonLd({
          type: "WebPage",
          name: ui.title_fa ?? "بایت کلاب",
          description: ui.ld_desc_fa || ui.sub_fa || "",
          url: "/club",
          baseUrl: "https://byte.food",
        });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: ui.title_fa ?? "بایت کلاب", url: "/club" },
    ],
    "https://byte.food",
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schemaLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <ClubScreen plans={plans} clubExperience={clubExperience} />
    </>
  );
}
