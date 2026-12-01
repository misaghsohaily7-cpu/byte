import type { Metadata } from "next";
import { getApprovedPartners } from "@/data";
import { PartnersIndexScreen } from "@/screens/partners-index-screen";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

const SITE_URL = "https://byte.food";
export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: "همکاران بایت — BYTE Partners",
  description: "فهرست همکاران، نانوایی‌ها، کارگاه‌ها و برندهای تخصصی تأییدشده برای همکاری و معرفی محصولات در بایت.",
  canonical: "/partners",
});

/** Public directory. The server projection contains approved partners only. */
export default async function PartnersIndexPage() {
  const partners = await getApprovedPartners();
  const listLd = buildItemListJsonLd(
    partners.map((p) => ({ name: p.name, url: `/partners/${p.slug}`, image: p.logo })),
    SITE_URL,
    { name: "همکاران بایت | BYTE Partners" },
  );
  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "همکاران بایت — BYTE Partners",
    description: "همکاران و برندهای تأییدشده برای نمایش عمومی در بایت.",
    url: "/partners",
    baseUrl: SITE_URL,
    mainEntity: listLd,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "همکاران", url: "/partners" },
    ],
    SITE_URL,
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <PartnersIndexScreen partners={partners} />
    </>
  );
}
