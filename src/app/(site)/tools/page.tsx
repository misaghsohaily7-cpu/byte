import type { Metadata } from "next";
import { UI } from "@/data";
import { ToolsScreen } from "@/screens/tools-screen";

/**
 * /tools — BYTE LAB hub, real server route (R2 Batch C). Static shell
 * with ISR (revalidate: 60); the module grid renders from the CALCULATOR
 * REGISTRY (MEGA P3) and stays interactive after hydration (language).
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.tools as Record<string, string>;
  return {
    title: "آزمایشگاه بایت — BYTE LAB",
    description: ui.sub_fa ?? ui.sub_en,
    alternates: { canonical: "/tools" },
    openGraph: {
      title: "آزمایشگاه بایت — BYTE LAB | BYTE",
      description: ui.sub_fa ?? ui.sub_en,
      url: "/tools",
    },
  };
}

export default function ToolsPage() {
  return <ToolsScreen />;
}
