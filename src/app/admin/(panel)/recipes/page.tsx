import type { Metadata } from "next";
import { listAdminRecipes } from "@/lib/repositories/recipes";
import { RecipesClient } from "./recipes-client";

/**
 * /admin/recipes — LIST (R4b-1). Server shell: 2 queries (page + count);
 * the client takes over for search/filter/pagination via the API.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Recipes",
  robots: { index: false, follow: false },
};

export default async function AdminRecipesPage() {
  const initial = await listAdminRecipes({ page: 1, pageSize: 10 });
  return <RecipesClient initial={initial} />;
}
