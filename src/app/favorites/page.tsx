import type { Metadata } from "next";
import { UI } from "@/data";
import { FavoritesScreen } from "@/screens/favorites-screen";

/**
 * /favorites — FAV.DAT, real server route shell (R2 Batch D).
 * The shelf itself is personal (localStorage + signed-in sync), so the
 * server shell only renders metadata; the client screen hydrates inside.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.favorites as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "علاقه‌مندی‌ها",
    description,
    alternates: { canonical: "/favorites" },
    openGraph: { title: "علاقه‌مندی‌ها | BYTE", description, url: "/favorites" },
  };
}

export default function FavoritesPage() {
  return <FavoritesScreen />;
}
