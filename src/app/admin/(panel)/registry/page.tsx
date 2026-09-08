import type { Metadata } from "next";
import {
  listRegistryIngredients,
  listRegistryTags,
  listRegistryVerticals,
} from "@/lib/repositories/registry";
import { RegistryClient } from "./registry-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Registry",
  robots: { index: false, follow: false },
};

/**
 * /admin/registry (B5) — Tags / Ingredients / Verticals CRUD.
 * View = any panel role via the (panel) layout; every mutation route
 * independently re-checks the live panel role (requirePanel).
 * Natural keys (Tag.slug, Ingredient.id, Vertical.id) are created once
 * and immutable afterwards.
 */
export default async function RegistryPage() {
  const [tags, ingredients, verticals] = await Promise.all([
    listRegistryTags(),
    listRegistryIngredients(),
    listRegistryVerticals(),
  ]);

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Registry</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          tags · ingredients · verticals — natural keys are immutable
        </p>
      </div>
      <RegistryClient
        initial={{ tags, ingredients, verticals }}
      />
    </div>
  );
}
