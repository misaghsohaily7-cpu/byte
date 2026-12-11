import type { Metadata } from "next";
import { buildGuidedModeMetadata, GuidedModePage } from "../guided-mode-page";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildGuidedModeMetadata(slug, "bake");
}

export default async function BakePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variation?: string | string[]; mode?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return GuidedModePage({ slug, searchParams: query, requestedMode: "bake" });
}
