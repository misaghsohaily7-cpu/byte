import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { getPublicPlaylist } from "@/lib/repositories/playlists";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const playlist = await getPublicPlaylist(slug);
  if (!playlist) return { title: "مجموعه پیدا نشد | BYTE", robots: { index: false, follow: false } };
  const title = `${playlist.titleFa} | BYTE`;
  const description = playlist.descriptionFa ?? "مسیری منتخب از دستورها و مقاله‌های BYTE.";
  return {
    title,
    description,
    alternates: { canonical: `/playlists/${playlist.slug}` },
    openGraph: { title, description, url: `/playlists/${playlist.slug}` },
  };
}

export default async function PlaylistDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const playlist = await getPublicPlaylist(slug);
  if (!playlist) notFound();
  return <PlaylistsScreen slug={slug} />;
}
