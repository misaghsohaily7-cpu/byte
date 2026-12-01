import type { Metadata } from "next";
import { UI } from "@/data";
import { FavoritesScreen } from "@/screens/favorites-screen";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.favorites as Record<string, string>;
  return buildPageMetadata({
    title: "علاقه‌مندی‌ها",
    description: ui.sub_fa ?? ui.sub_en,
    canonical: "/favorites",
    noIndex: true,
    follow: true,
  });
}

export default function FavoritesPage() {
  return <FavoritesScreen />;
}
