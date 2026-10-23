import type { Metadata } from "next";
import { GuidedModePage } from "../guided-mode-page";

export const revalidate = 60;
export const metadata: Metadata = { title: "Brew Mode | BYTE", robots: { index: false, follow: true } };

export default async function BrewPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variation?: string | string[]; mode?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return GuidedModePage({ slug, searchParams: query, requestedMode: "brew" });
}
