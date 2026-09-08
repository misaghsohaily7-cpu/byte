import type { Metadata } from "next";
import { ConstructionScreen } from "@/screens/construction-screen";
import { ContentProvider } from "@/data/client";
import { buildSiteSnapshot } from "@/lib/site-content";

/**
 * /404 — root not-found boundary.
 * SAFETY: Wrapped in try/catch to prevent DB errors from crashing the 404 page itself.
 * LAYOUT: Removed <PublicShell> to prevent double headers, as root layout.tsx already provides it.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "صفحه پیدا نشد",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  let content;
  try {
    content = await buildSiteSnapshot();
  } catch (error) {
    console.error("[not-found] buildSiteSnapshot failed, using fallback:", error);
    content = null;
  }

  // Fallback if DB is completely down or snapshot fails
  if (!content) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream text-ink">
        <div className="border-4 border-ink bg-surface p-8 text-center shadow-hard">
          <h1 className="font-mono text-6xl font-bold text-brand">404</h1>
          <p className="mt-4 font-mono text-lg" dir="rtl">
            صفحه مورد نظر پیدا نشد.
          </p>
          <a 
            href="/" 
            className="mt-6 inline-block rounded border-2 border-ink bg-ink px-6 py-2 font-mono text-sm font-bold uppercase tracking-widest text-cream transition-colors hover:bg-ink-soft"
          >
            بازگشت به خانه
          </a>
        </div>
      </div>
    );
  }

  // Normal render path (NO PublicShell here to avoid double headers)
  return (
    <ContentProvider content={content}>
      <ConstructionScreen />
    </ContentProvider>
  );
}