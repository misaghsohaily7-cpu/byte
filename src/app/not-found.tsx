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
        <section className="w-full max-w-xl rounded-base border-2 border-border border-s-4 border-s-brand bg-surface p-6 text-center shadow-hard-lg sm:p-10">
          <img
            src="/img/crumb-mascot-og.png"
            alt="Crumb"
            width={96}
            height={96}
            className="mx-auto size-24 object-contain"
          />
          <span
            dir="ltr"
            className="mt-5 inline-flex min-h-7 items-center rounded-base border-2 border-border bg-mustard px-3 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-ink-on-accent"
          >
            404 · صفحه پیدا نشد
          </span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            صفحه پیدا نشد · Page not found
          </h1>
          <p className="mx-auto mt-3 max-w-[46ch] text-sm leading-7 text-ink-soft" dir="auto">
            نشانی صفحه پیدا نشد؛ جست‌وجو کنید یا به خانه برگردید. / We couldn’t find this page. Search BYTE or return home.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-base border-2 border-border bg-main px-5 text-sm font-bold text-main-foreground shadow-hard-sm transition hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
            >
              خانه · Home
            </Link>
            <Link
              href="/search"
              className="inline-flex min-h-11 items-center justify-center rounded-base border-2 border-border bg-surface px-5 text-sm font-bold text-ink shadow-hard-sm transition hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
            >
              جست‌وجو · Search
            </Link>
            <Link
              href="/recipes"
              className="inline-flex min-h-11 items-center justify-center rounded-base border-2 border-transparent px-4 text-sm font-bold text-ink-soft transition hover:bg-surface-dim hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
            >
              دستورها · Recipes
            </Link>
          </div>
        </section>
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
