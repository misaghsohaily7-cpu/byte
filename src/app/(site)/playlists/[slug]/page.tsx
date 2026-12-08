import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { getPublicPlaylistDetail, listPublicPlaylists } from "@/lib/repositories/playlists";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

const SITE_URL = "https://byte.food";
export const revalidate = 60;

const readPlaylistDetail = cache(getPublicPlaylistDetail);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const playlist = await readPlaylistDetail(slug);
  if (!playlist) notFound();
  const title = playlist.metaTitleFa ?? playlist.titleFa;
  const description = playlist.metaDescriptionFa ?? playlist.descriptionFa;
  return buildPageMetadata({
    title,
    description,
    fallbackDescription: `${playlist.titleFa} — مجموعهٔ موضوعی دست‌چین‌شده از دستور پخت‌ها، یادداشت‌ها و محصولات مرتبط در بایت.`,
    canonical: `/playlists/${playlist.slug}`,
    image: playlist.socialImage || playlist.coverImage,
    imageAlt: title,
  });
}

export default async function PlaylistDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [playlist, allPlaylists] = await Promise.all([
    readPlaylistDetail(slug),
    listPublicPlaylists(),
  ]);
  if (!playlist) notFound();
  const relatedPlaylists = allPlaylists.filter((pl) => pl.slug !== slug).slice(0, 3);
  const itemListLd = buildItemListJsonLd(
    playlist.items.map((item) => ({
      name: item.slug,
      url:
        item.kind === "recipe"
          ? `/recipes/${item.slug}`
          : item.kind === "article"
            ? `/log/${item.slug}`
            : `/shop/${item.slug}`,
    })),
    SITE_URL,
    { name: playlist.titleFa },
  );
  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: playlist.titleFa,
    description: playlist.descriptionFa || `${playlist.titleFa} — مجموعهٔ بایت.`,
    url: `/playlists/${playlist.slug}`,
    baseUrl: SITE_URL,
    ...(itemListLd ? { mainEntity: itemListLd } : {}),
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "مجموعه‌ها", url: "/playlists" },
      { name: playlist.titleFa, url: `/playlists/${playlist.slug}` },
    ],
    SITE_URL,
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <PlaylistsScreen slug={slug} playlist={playlist} relatedPlaylists={relatedPlaylists} />
    </>
  );
}
