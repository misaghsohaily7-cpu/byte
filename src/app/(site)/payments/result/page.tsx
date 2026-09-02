import type { Metadata } from "next";
import { getPaymentByOrderRef } from "@/lib/repositories/payments";
import { PaymentResultScreen } from "@/screens/payment-result-screen";

/**
 * /payments/result — the RECEIPT (R5b Phase 2). Terminal state of the
 * payment flow: every gateway return lands here (mock 303 chain today,
 * zarinpal browser-return tomorrow). Reads the row by ?ref= — the URL
 * param is the capability, the DB is the truth. noindex.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "رسید پرداخت — BYTE",
  description: "RECEIPT.DAT — وضعیت نهایی پرداخت در دفتر بایت.",
  robots: { index: false, follow: false },
};

export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const payment = ref ? await getPaymentByOrderRef(ref) : null;
  return <PaymentResultScreen payment={payment} />;
}
