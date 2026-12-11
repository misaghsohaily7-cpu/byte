import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { ConstructionScreen } from "@/screens/construction-screen";
import { ContentProvider } from "@/data/client";
import { buildPublicSiteShellSnapshot } from "@/lib/site-content";

/**
 * /404 — root not-found boundary for unmatched routes outside the (site) group.
 * SAFETY: Wrapped in try/catch to prevent DB errors from crashing the 404 page itself.
 * LAYOUT: Root layout.tsx omits <PublicShell> (only (site)/layout.tsx mounts it),
 * so this boundary mounts <PublicShell> directly and passes `embedded` to
 * <ConstructionScreen> to avoid nested <main> landmarks.
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "صفحه پیدا نشد · Page not found",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  let content;
  try {
    content = await buildPublicSiteShellSnapshot();
  } catch (error) {
    console.error("[not-found] buildPublicSiteShellSnapshot failed, using fallback:", error);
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

  // Normal render path: root layout.tsx has no public chrome, so mount PublicShell here.
  return (
    <ContentProvider content={content}>
      <PublicShell>
        <ConstructionScreen embedded />
      </PublicShell>
    </ContentProvider>
  );
}
