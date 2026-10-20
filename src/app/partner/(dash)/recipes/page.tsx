import type { Metadata } from "next";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { RecipesClient } from "./recipes-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "دستورهای من — Partner recipes",
  robots: { index: false, follow: false },
};

/** /partner/recipes (PHASE 3A-UX) — dedicated list of the partner's recipes. */
export default async function PartnerRecipesPage() {
  await requireApprovedPartnerPage("/partner/recipes");

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {"// PARTNER.RECIPES"}
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-2xl font-bold">دستورهای من</h1>
      <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        My Recipes — status: approved = public · pending = under review · rejected = hidden
      </p>
      <RecipesClient />
    </div>
  );
}
