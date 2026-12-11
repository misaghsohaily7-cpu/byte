import type { Metadata } from "next";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

const SITE_URL = "https://byte.food";
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "مجموعه‌ها",
    description: "مجموعه‌های موضوعی و گلچین‌شدهٔ بایت از دستور پخت‌ها، یادداشت‌های علمی و محصولات منتخب.",
    canonical: "/playlists",
  });
}

export default async function PlaylistsPage() {
  const playlists = await listPublicPlaylists("index");
  const listLd = buildItemListJsonLd(
    playlists.map((pl) => ({ name: pl.titleFa, url: `/playlists/${pl.slug}`, image: pl.coverImage })),
    SITE_URL,
    { name: "مجموعه‌های BYTE" },
  );
  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "مجموعه‌ها | BYTE",
    description: "مجموعه‌های موضوعی بایت از دستورها، مقاله‌ها و محصولات مرتبط.",
    url: "/playlists",
    baseUrl: SITE_URL,
    mainEntity: listLd,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "مجموعه‌ها", url: "/playlists" },
    ],
    SITE_URL,
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <PlaylistsScreen playlists={playlists} />
    </>
  );
}
