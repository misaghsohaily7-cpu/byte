import type { Metadata } from "next";
import { getPaymentByOrderRef } from "@/lib/repositories/payments";
import { MockCheckoutScreen } from "@/screens/mock-checkout-screen";

/**
 * /payments/mock/checkout — THE FAKE GATEWAY SCREEN (R5b Phase 2).
 * Public by design (it plays the external bank). Amount/status come
 * from the DB row via ?ref= — URL params are never trusted for display.
 * The pay/cancel buttons are a NATIVE form POST to
 * /api/payments/mock/settle (zero client JS — exactly how a PSP page
 * behaves). noindex: simulated transaction surface.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "درگاه پرداخت آزمایشی — BYTE",
  description: "MOCK PAY GATEWAY — شبیه‌ساز درگاه پرداخت (ابزار توسعه).",
  robots: { index: false, follow: false },
};

export default async function MockCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const payment = ref ? await getPaymentByOrderRef(ref) : null;
  return <MockCheckoutScreen payment={payment} />;
}
