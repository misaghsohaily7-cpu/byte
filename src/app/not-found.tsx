import type { Metadata } from "next";
import { ConstructionScreen } from "@/screens/construction-screen";

/**
 * /404 — root not-found boundary (R2 Batch D: the legacy catch-all is
 * gone, so every unmatched URL lands here). Construction screen + CRUMB,
 * wrapped by the root layout (header/footer stay alive).
 */
export const metadata: Metadata = {
  title: "صفحه پیدا نشد",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return <ConstructionScreen />;
}
