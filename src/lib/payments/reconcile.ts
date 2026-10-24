import { getProviderByName } from "@/lib/payments";
import { getPaymentByOrderRef, getPaymentForVerification, settlePaymentFromPending } from "@/lib/repositories/payments";

/** Verify using the authority and amount stored for this order, then settle once. */
export async function reconcilePayment(
  orderRef: string,
  callback?: { authority?: string | null; status?: string | null },
) {
  const payment = await getPaymentForVerification(orderRef);
  if (!payment) return { payment: null, error: "not_found" as const };
  if (payment.status !== "pending") return { payment: await getPaymentByOrderRef(orderRef), error: null };
  if (!payment.gatewayRef) return { payment: await getPaymentByOrderRef(orderRef), error: "authority_missing" as const };

  // Browser callbacks are untrusted. ZarinPal returns its authority on both
  // successful and cancelled checkouts; require it before acting on either
  // status so a guessed order reference cannot cancel a pending payment.
  if (payment.provider === "zarinpal" && callback && !callback.authority) {
    return { payment: await getPaymentByOrderRef(orderRef), error: "authority_missing" as const };
  }
  if (payment.provider === "zarinpal" && callback?.authority !== undefined && callback.authority !== payment.gatewayRef) {
    return { payment: await getPaymentByOrderRef(orderRef), error: "authority_mismatch" as const };
  }
  const status = callback?.status?.toUpperCase();
  if (payment.provider === "zarinpal" && callback?.status && status !== "OK" && status !== "NOK") {
    return { payment: await getPaymentByOrderRef(orderRef), error: null };
  }

  const provider = getProviderByName(payment.provider);
  const result = await provider.verifyPayment(payment.gatewayRef, payment.amount, payment.currency);
  await settlePaymentFromPending(orderRef, {
    paid: result.paid,
    providerRef: result.providerRef,
    // Even a browser's NOK callback must be confirmed server-to-server. If
    // verification says unpaid, preserve the useful cancelled state.
    rawOutcome: !result.paid && payment.provider === "zarinpal" && status === "NOK"
      ? "cancelled"
      : typeof result.raw?.outcome === "string" ? result.raw.outcome : undefined,
  });
  return { payment: await getPaymentByOrderRef(orderRef), error: null };
}
