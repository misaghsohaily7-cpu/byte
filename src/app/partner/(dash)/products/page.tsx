import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { ProductsClient } from "./products-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "محصولات من — Partner products",
  robots: { index: false, follow: false },
};

/**
 * /partner/products (PHASE 3A-UX) — dedicated list of the partner's own
 * products with moderation status. Owner-scoped by the API (requirePartner);
 * the page gate mirrors the dashboard.
 */
export default async function PartnerProductsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/partner/apply");
  const partner = await getPartnerByUserId(userId);
  if (!partner || partner.status !== "approved") redirect("/partner");

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6" dir="ltr">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {"// PARTNER.PRODUCTS"}
      </p>
      <h1 dir="rtl" className="mt-1 font-display text-2xl font-bold">محصولات من</h1>
      <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
        My Products — status: approved = public · pending = under review · rejected = hidden
      </p>
      <ProductsClient />
    </div>
  );
}
