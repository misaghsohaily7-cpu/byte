import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getUserRole, isAdminRole } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { listAdminPartners } from "@/lib/repositories/partners";
import { PartnersClient } from "./partners-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Partners",
  robots: { index: false, follow: false },
};

/**
 * /admin/partners (PHASE 3A) — partner moderation: approve/reject/suspend,
 * commission + trusted toggles. Server-fetched initial list; the client
 * refetches per status filter. P2 — ADMIN-ONLY page gate (retro 403 card);
 * the API enforces requireAdmin independently.
 */
export default async function AdminPartnersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  const role = userId ? await getUserRole(userId) : null;
  if (!isAdminRole(role)) {
    return <AdminForbidden page="/admin/partners" role={role} />;
  }

  const partners = await listAdminPartners("all");
  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Partners</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          B2B applications · commission · trust · suspension
        </p>
      </div>
      <PartnersClient
        initial={partners.map((p) => ({
          id: p.id,
          businessName: p.businessName,
          slug: p.slug,
          status: p.status,
          commissionRate: p.commissionRate,
          isTrusted: p.isTrusted,
          createdAt: p.createdAt.toISOString(),
          ownerEmail: p.user.email,
          ownerName: p.user.name,
          verticals: p.verticals.map((v) => ({ id: v.id, nameEn: v.nameEn, nameFa: v.nameFa })),
          productCount: p._count.products,
          recipeCount: p._count.recipes,
        }))}
      />
    </div>
  );
}
