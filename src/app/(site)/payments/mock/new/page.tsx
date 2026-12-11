import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canAcceptPayments } from "@/lib/payments";
import { MockConsoleScreen } from "@/screens/mock-console-screen";

/**
 * /payments/mock/new — DEV CONSOLE for the mock payment socket (R5b
 * Phase 2). Login-gated client screen; creates a pending Payment via
 * POST /api/payments and forwards the browser to the fake gateway
 * checkout. noindex: a test console has no business in search engines.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "کنسول پرداخت آزمایشی — BYTE",
  description: "MOCK.SYS — ساخت پرداخت آزمایشی بدون پول واقعی (ابزار توسعه).",
  robots: { index: false, follow: true },
};

export default function MockPaymentNewPage() {
  if (process.env.NODE_ENV === "production" || !canAcceptPayments()) {
    notFound();
  }
  return <MockConsoleScreen />;
}
