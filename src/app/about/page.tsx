import type { Metadata } from "next";
import { UI } from "@/data";
import { AboutScreen } from "@/screens/about-screen";

/**
 * /about — the BYTE origin story, real server route (R2 Batch D).
 * Metadata + canonical are server-rendered; the screen hydrates inside
 * so the FA/EN toggle keeps working live.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.about as Record<string, string>;
  const description = ui.lede_fa ?? ui.lede_en ?? "";
  return {
    title: "درباره",
    description,
    alternates: { canonical: "/about" },
    openGraph: { title: "درباره | BYTE", description, url: "/about" },
  };
}

export default function AboutPage() {
  return <AboutScreen />;
}
