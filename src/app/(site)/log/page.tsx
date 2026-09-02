import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { LogScreen } from "@/screens/log-screen";

/**
 * /log — THE BYTE LOG directory, real server route (R2 Batch D).
 * Metadata + canonical are server-rendered; the filterable directory
 * hydrates inside. ?vertical/?tag state needs the Suspense boundary
 * for static prerendering. (The /log index was the last legacy holdout
 * from Batch B — it dies with the catch-all here.)
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.log as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "لاگ",
    description,
    alternates: { canonical: "/log" },
    openGraph: { title: "لاگ | BYTE", description, url: "/log" },
  };
}

export default function LogPage() {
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
      <LogScreen />
    </Suspense>
  );
}
