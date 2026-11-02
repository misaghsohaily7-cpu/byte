import type { Metadata } from "next";
import Link from "next/link";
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
  title: "صفحه پیدا نشد · Page not found",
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

  // Static bilingual fallback if the public snapshot itself is unavailable.
  if (!content) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center bg-cream px-4 py-16 text-ink">
        <div className="w-full max-w-xl border-2 border-ink border-e-4 border-e-brand bg-surface p-6 text-center shadow-hard sm:p-9">
          <p className="font-mono text-5xl font-bold text-brand-deep" dir="ltr">404</p>
          <h1 className="mt-4 font-display text-2xl font-bold">صفحه پیدا نشد · Page not found</h1>
          <p className="mt-3 text-sm leading-7 text-ink-soft" dir="auto">
            نشانی صفحه پیدا نشد؛ جست‌وجو کنید یا به خانه برگردید. / We couldn’t find this page. Search BYTE or return home.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/" className="inline-flex min-h-11 items-center justify-center border-2 border-ink bg-mustard px-4 font-bold text-ink shadow-hard-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">خانه · Home</Link>
            <Link href="/search" className="inline-flex min-h-11 items-center justify-center border-2 border-ink bg-surface px-4 font-bold text-ink shadow-hard-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep">جست‌وجو · Search</Link>
          </div>
        </div>
      </main>
    );
  }

  // Normal render path (NO PublicShell here to avoid double headers)
  return (
    <ContentProvider content={content}>
      <ConstructionScreen />
    </ContentProvider>
  );
}
