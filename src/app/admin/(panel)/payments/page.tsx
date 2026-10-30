import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { PaymentReconciliationClient } from "@/components/admin/payment-reconciliation-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin — Payment Reconciliation", robots: { index: false, follow: false } };

export default async function AdminPaymentsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/payments" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");
  return (
    <div className="space-y-5" dir="ltr">
      <header>
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE.CLUB · OPERATIONS</p>
        <h1 className="mt-1 font-mono text-xl font-bold uppercase tracking-widest">Payment reconciliation</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-soft">Review checkouts whose provider result was not confirmed. A pending payment never grants membership; only a verified server response can settle it.</p>
      </header>
      <PaymentReconciliationClient />
    </div>
  );
}
