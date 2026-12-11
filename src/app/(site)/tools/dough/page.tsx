import { redirect } from "next/navigation";

/**
 * /tools/dough — MOVED (MEGA P3): the old DOUGH.CALC screen folded into the
 * registry-driven /tools/bread-scaler engine (the ?v=<recipe>/<variation>
 * deep-link contract survives — the query is forwarded and the engine
 * pre-selects the matching recipe + variation). Server redirect = 307.
 */
export const dynamic = "force-dynamic";

export default async function OldDoughPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; recipe?: string; variation?: string }>;
}) {
  const { v, recipe, variation } = await searchParams;
  if (recipe && variation) {
    redirect(`/tools/bread-scaler?recipe=${encodeURIComponent(recipe)}&variation=${encodeURIComponent(variation)}`);
  }
  if (v) {
    const [recipeSlug, variationSlug] = v.split("/");
    if (recipeSlug && variationSlug) {
      redirect(`/tools/bread-scaler?recipe=${encodeURIComponent(recipeSlug)}&variation=${encodeURIComponent(variationSlug)}`);
    }
    redirect(`/tools/bread-scaler?v=${encodeURIComponent(v)}`);
  }
  redirect("/tools/bread-scaler");
}
