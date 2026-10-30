import type { Metadata } from "next";
import { PlaylistsScreen } from "@/screens/playlists-screen";
import { listPublicPlaylists } from "@/lib/repositories/playlists";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "مجموعه‌ها",
    description: "مجموعه‌های موضوعی BYTE از دستورها، مقاله‌ها و محصولات مرتبط.",
    alternates: { canonical: "/playlists" },
    openGraph: { title: "مجموعه‌ها | BYTE", description: "مجموعه‌های موضوعی BYTE از دستورها، مقاله‌ها و محصولات مرتبط.", url: "/playlists" },
  };
}

export default async function PlaylistsPage() {
  const playlists = await listPublicPlaylists("index");
  return <PlaylistsScreen playlists={playlists} />;
}
