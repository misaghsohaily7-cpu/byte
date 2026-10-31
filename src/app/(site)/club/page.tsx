import type { Metadata } from "next";
import { UI } from "@/data";
import { listActivePlans } from "@/lib/repositories/members";
import { ClubScreen } from "@/screens/club-screen";
import { serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /club — BYTE CLUB landing (R5b Phase 4). Public marketing surface,
 * retro style. ISR (revalidate: 60) — the SERVER shell stays
 * session-free so it caches like every other public page; membership
 * state is resolved client-side via /api/me/membership (CTA logic).
 * JSON-LD: an OfferCatalog describing ONLY the real plans — no fake
 * checkout exists, so the offers are honest placeholders wired to the
 * manual-activation flow.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.club as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: ui.title_fa ?? "بایت کلاب",
    description,
    alternates: { canonical: "/club" },
    openGraph: {
      title: `${ui.title_en} | BYTE`,
      description,
      url: "/club",
    },
  };
}

export default async function ClubPage() {
  const plans = await listActivePlans();
  const ui = UI.club as Record<string, string>;

  const offerLd = {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: "BYTE CLUB",
    description: ui.ld_desc_fa ?? "",
    url: "https://byte.food/club",
    itemListElement: plans.filter((plan) => plan.canPurchase).map((plan) => ({
      "@type": "Offer",
      name: plan.nameFa,
      description: plan.interval,
      price: plan.priceAmount,
      priceCurrency: plan.currency,
      availability: "https://schema.org/InStock",
      url: "https://byte.food/club",
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(offerLd) }} />
      <ClubScreen plans={plans} />
    </>
  );
}
