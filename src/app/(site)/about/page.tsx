import type { Metadata } from "next";
import { UI } from "@/data";
import { AboutScreen } from "@/screens/about-screen";
import { buildBreadcrumbJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.about as Record<string, string>;
  return buildPageMetadata({
    title: "درباره",
    description: ui.lede_fa ?? ui.lede_en,
    canonical: "/about",
  });
}

export default function AboutPage() {
  const ui = UI.about as Record<string, string>;
  const pageLd = buildWebPageJsonLd({
    type: "AboutPage",
    name: "درباره بایت | BYTE",
    description: ui.lede_fa ?? ui.lede_en ?? "",
    url: "/about",
    baseUrl: "https://byte.food",
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "درباره", url: "/about" },
    ],
    "https://byte.food",
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <AboutScreen />
    </>
  );
}
