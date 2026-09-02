import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { MeScreen } from "@/screens/me-screen";

/**
 * /me — MY.ACCOUNT, real server route shell (R2 Batch D).
 * Session-guarded client screen hydrates inside; ?tab= state needs the
 * Suspense boundary for static prerendering. /me is disallowed in
 * robots.ts (personal file — not for search engines).
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.me as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: ui.title_fa ?? "حساب من",
    description,
    alternates: { canonical: "/me" },
    robots: { index: false, follow: false },
  };
}

export default function MePage() {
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
      <MeScreen />
    </Suspense>
  );
}
