"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/context/language-context";

export default function SiteError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { isFa, dir } = useLanguage();
  return (
    <div className="flex min-h-[55vh] flex-1 items-center justify-center bg-cream px-4 py-12" dir={dir}>
      <Card role="alert" className="w-full max-w-2xl gap-0 border-e-4 border-e-brand-deep p-6 sm:p-8">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">BYTE · {isFa ? "خطای صفحه" : "PAGE ERROR"}</p>
        <h1 className="mt-3 font-display text-2xl font-bold">{isFa ? "این صفحه درست باز نشد" : "This page didn’t load correctly"}</h1>
        <p className="mt-3 max-w-[60ch] text-sm leading-7 text-ink-soft">
          {isFa ? "می‌توانید دوباره تلاش کنید یا برای ادامه به جست‌وجو و خانه برگردید." : "Try again, or continue with search or the home page."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="button" onClick={retry}>
            {isFa ? "تلاش دوباره" : "Try again"}
          </Button>
          <Button asChild variant="outline"><Link href="/search">{isFa ? "جست‌وجو" : "Search"}</Link></Button>
          <Button asChild variant="ghost"><Link href="/">{isFa ? "خانه" : "Home"}</Link></Button>
        </div>
      </Card>
    </div>
  );
}
