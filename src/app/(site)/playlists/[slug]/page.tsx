import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { getPublicPlaylist, getPublicPlaylistDetail } from "@/lib/repositories/playlists";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const playlist = await getPublicPlaylist(slug);
  if (!playlist) return { title: "مجموعه پیدا نشد", robots: { index: false, follow: false } };
  const title = playlist.metaTitleFa ?? playlist.titleFa;
  const description = playlist.metaDescriptionFa ?? playlist.descriptionFa ?? "مجموعه‌ای موضوعی از دستورها، مقاله‌ها و محصولات BYTE.";
  return {
    title,
    description,
    alternates: { canonical: `/playlists/${playlist.slug}` },
    openGraph: {
      title,
      description,
      url: `/playlists/${playlist.slug}`,
      ...(playlist.socialImage || playlist.coverImage ? { images: [playlist.socialImage ?? playlist.coverImage!] } : {}),
    },
  };
}

export default async function PlaylistDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const playlist = await getPublicPlaylistDetail(slug);
  if (!playlist) notFound();
  return <PlaylistsScreen slug={slug} playlist={playlist} />;
}
