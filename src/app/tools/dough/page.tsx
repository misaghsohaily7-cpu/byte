import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { DoughCalculatorScreen } from "@/screens/dough-calculator-screen";

/**
 * /tools/dough — DOUGH.CALC, real server route shell (R2 Batch C).
 * Metadata + canonical are server-rendered; the fully-interactive
 * calculator hydrates inside as a client component. ?v=<recipe>/<variation>
 * deep links keep working exactly as before (the screen preloads the
 * formula from the repository layer). useSearchParams needs the
 * Suspense boundary for static prerendering.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.tools as Record<string, string>;
  return {
    title: "ماشین‌حساب خمیر — BYTE LAB",
    description: ui.calc_sub_fa ?? ui.calc_sub_en,
    alternates: { canonical: "/tools/dough" },
    openGraph: {
      title: "ماشین‌حساب خمیر — BYTE LAB | BYTE",
      description: ui.calc_sub_fa ?? ui.calc_sub_en,
      url: "/tools/dough",
    },
  };
}

export default function DoughCalculatorPage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
          <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
            LOADING…
          </p>
        </div>
      }
    >
      <DoughCalculatorScreen />
    </Suspense>
  );
}
