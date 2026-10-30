"use client";

import { useState } from "react";
import type { ReferralListItem } from "@/lib/repositories/referrals";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

export function ReferralList({ referrals }: { referrals: ReferralListItem[] }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const safePage = Math.min(page, Math.max(1, Math.ceil(referrals.length / pageSize)));

  if (referrals.length === 0) {
    return <p className="p-4 font-mono text-xs text-ink-soft">No referrals yet — share your link!</p>;
  }

  return (
    <div className="space-y-2">
      <AdminListPagination page={safePage} pageSize={pageSize} total={referrals.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="divide-y-2 divide-line">
        {sliceAdminPage(referrals, safePage, pageSize).map((referral) => (
          <li key={referral.user.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
              {referral.user.name ?? (referral.user.instagramHandle ? `@${referral.user.instagramHandle}` : "Creator")}
            </span>
            <span className="font-mono text-[10px] text-ink-soft">
              joined {referral.joinedAt ? referral.joinedAt.slice(0, 10) : "—"}
            </span>
            <span
              className={
                referral.status === "successful"
                  ? "border-2 border-leaf-deep bg-leaf/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-leaf-deep"
                  : "border-2 border-mustard bg-mustard/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-crust"
              }
            >
              {referral.status === "successful" ? "✓ approved" : "⏳ pending"}
            </span>
          </li>
        ))}
      </ul>
      <AdminListPagination page={safePage} pageSize={pageSize} total={referrals.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}
