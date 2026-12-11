export type AdminApprovalCounts = {
  partners?: number;
  products?: number;
  recipes?: number;
  verifications?: number;
};

export function approvalBadgeCount(
  destination: "approvals" | "partners",
  counts: AdminApprovalCounts | null | undefined,
): number {
  if (destination === "partners") return counts?.partners ?? 0;
  return (counts?.products ?? 0) + (counts?.recipes ?? 0) + (counts?.verifications ?? 0);
}
