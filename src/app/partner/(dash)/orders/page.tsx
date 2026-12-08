import type { Metadata } from "next";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { getPartnerSettlementOverview } from "@/lib/repositories/partner-settlements";
import {
  getPartnerSalesSummary,
  listPartnerFulfillments,
} from "@/lib/repositories/shop-fulfillments";
import { PartnerOrdersClient } from "./partner-orders-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سفارش‌های همکار — Partner orders",
  robots: { index: false, follow: false },
};

export default async function PartnerOrdersPage() {
  const { partner } = await requireApprovedPartnerPage("/partner/orders");
  const [orders, summary, settlementOverview] = await Promise.all([
    listPartnerFulfillments(partner.id),
    getPartnerSalesSummary(partner.id),
    getPartnerSettlementOverview(partner.id),
  ]);

  return (
    <PartnerOrdersClient
      businessName={partner.businessName}
      initialOrders={orders}
      initialSummary={summary}
      settlementSummary={settlementOverview.partners[0] ?? null}
    />
  );
}
