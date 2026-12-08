"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="site"
      variant="site"
      badgeFa="خطای صفحه"
      badgeEn="PAGE ERROR"
      titleFa="این صفحه درست باز نشد"
      titleEn="This page didn’t load correctly"
      descriptionFa="می‌توانید دوباره تلاش کنید یا برای ادامه به جست‌وجو و خانه برگردید."
      descriptionEn="Try again, or continue with search or the home page."
      actions={[
        { href: "/search", labelFa: "جست‌وجو", labelEn: "Search", variant: "outline" },
        { href: "/", labelFa: "خانه", labelEn: "Home", variant: "ghost" },
      ]}
    />
  );
}
