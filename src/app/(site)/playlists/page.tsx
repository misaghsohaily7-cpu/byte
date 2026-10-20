import type { Metadata } from "next";
import { PlaylistsScreen } from "@/screens/playlists-screen";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "مجموعه‌ها | BYTE",
    description: "مسیرهای منتخب BYTE از دستورها و مقاله‌های مرتبط.",
    alternates: { canonical: "/playlists" },
    openGraph: { title: "مجموعه‌ها | BYTE", description: "مسیرهای منتخب BYTE از دستورها و مقاله‌های مرتبط.", url: "/playlists" },
  };
}

export default function PlaylistsPage() {
  return <PlaylistsScreen />;
}
