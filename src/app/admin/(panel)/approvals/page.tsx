import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getUserRole, isAdminRole } from "@/lib/repositories/users";
import { getPendingPartnerApplicationCount, listPendingApprovals } from "@/lib/repositories/partners";
import { ApprovalsClient } from "./approvals-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Approvals",
  robots: { index: false, follow: false },
};

/**
 * /admin/approvals — pending product and recipe content moderation.
 * Partner applications are managed separately on the admin-only Partners page.
 */
export default async function AdminApprovalsPage() {
  const [products, recipes, session] = await Promise.all([
    listPendingApprovals("products"),
    listPendingApprovals("recipes"),
    getServerSession(authOptions).catch(() => null),
  ]);
  const role = session?.user?.id ? await getUserRole(session.user.id) : null;
  const pendingPartnerApplications = isAdminRole(role)
    ? await getPendingPartnerApplicationCount()
    : 0;
  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Approvals</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          products and recipes · approve → public · reject → hidden
        </p>
      </div>
      {pendingPartnerApplications > 0 && (
        <aside className="flex flex-wrap items-center justify-between gap-3 border-2 border-brand bg-brand/10 p-3 shadow-hard-sm">
          <p className="font-mono text-xs leading-relaxed">
            <strong>{pendingPartnerApplications} partner application{pendingPartnerApplications === 1 ? "" : "s"}</strong>
            {" "}waiting for review. Applications are handled in the Partners section.
          </p>
          <Link
            href="/admin/partners"
            className="pressable-sm inline-flex min-h-9 items-center border-2 border-ink bg-cream px-3 font-mono text-[10px] font-bold uppercase tracking-wider text-ink"
          >
            Review applications →
          </Link>
        </aside>
      )}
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
