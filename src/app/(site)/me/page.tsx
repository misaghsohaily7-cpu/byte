import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { UI } from "@/data";
import { MeScreen } from "@/screens/me-screen";

/**
 * /me — MY.ACCOUNT (C5-2; R2: real server route — metadata lives in the page).
 * P2 — SERVER gate: anonymous visitors get a 307 → /login before any
 * personal markup ships; the session check costs no extra query (JWT read).
 * ?tab= state still needs the Suspense boundary. /me stays disallowed in
 * robots.ts (personal file — not for search engines).
 */
export const dynamic = "force-dynamic";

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

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const session = await getServerSession(authOptions).catch(() => null);
  if (!session?.user) {
    const { tab } = await searchParams;
    const requestedTab = Array.isArray(tab) ? tab[0] : tab;
    const returnPath = requestedTab && ["formulas", "comments", "payments"].includes(requestedTab)
      ? `/me?tab=${encodeURIComponent(requestedTab)}`
      : "/me";
    redirect(`/login?next=${encodeURIComponent(returnPath)}`);
  }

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
