import type { Metadata } from "next";
import { listPendingApprovals } from "@/lib/repositories/partners";
import { ApprovalsClient } from "./approvals-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Approvals",
  robots: { index: false, follow: false },
};

/**
 * /admin/approvals (PHASE 3A) — partner content moderation queue:
 * pending products + recipes with approve/reject row actions.
 */
export default async function AdminApprovalsPage() {
  const [products, recipes] = await Promise.all([
    listPendingApprovals("products"),
    listPendingApprovals("recipes"),
  ]);
  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Approvals</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          partner submissions · approve → public · reject → hidden
        </p>
      </div>
      <ApprovalsClient
        products={products.map((p) => ({
          id: p.id,
          nameFa: p.nameFa,
          nameEn: p.nameEn,
          slug: p.slug,
          image: p.image,
          priceFa: p.priceFa,
          partnerName: p.partner?.businessName ?? "—",
          createdAt: p.createdAt.toISOString(),
        }))}
        recipes={recipes.map((r) => ({
          id: r.id,
          nameFa: r.titleFa,
          nameEn: r.titleEn,
          slug: r.slug,
          image: r.image,
          priceFa: null,
          partnerName: r.partner?.businessName ?? "—",
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
