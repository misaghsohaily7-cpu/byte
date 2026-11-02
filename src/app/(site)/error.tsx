"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { RetroButton } from "@/components/retro/retro-button";

export default function SiteError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { isFa, dir } = useLanguage();
  return (
    <main className="flex min-h-[55vh] flex-1 items-center justify-center bg-cream px-4 py-12" dir={dir}>
      <section role="alert" className="w-full max-w-2xl border-2 border-ink border-e-4 border-e-brand bg-surface p-6 shadow-hard sm:p-8">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">BYTE · {isFa ? "خطای صفحه" : "PAGE ERROR"}</p>
        <h1 className="mt-3 font-display text-2xl font-bold">{isFa ? "این صفحه درست باز نشد" : "This page didn’t load correctly"}</h1>
        <p className="mt-3 max-w-[60ch] text-sm leading-7 text-ink-soft">
          {isFa ? "می‌توانید دوباره تلاش کنید یا برای ادامه به جست‌وجو و خانه برگردید." : "Try again, or continue with search or the home page."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <RetroButton type="button" tone="primary" onClick={retry}>
            {isFa ? "تلاش دوباره" : "Try again"}
          </RetroButton>
          <RetroButton asChild tone="ghost"><Link href="/search">{isFa ? "جست‌وجو" : "Search"}</Link></RetroButton>
          <RetroButton asChild tone="ghost"><Link href="/">{isFa ? "خانه" : "Home"}</Link></RetroButton>
        </div>
      </section>
    </main>
  );
}
