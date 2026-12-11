"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function PartnerError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="partner"
      variant="standalone-panel"
      badgeFa="پنل همکار · خطا"
      badgeEn="PARTNER PANEL · ERROR"
      titleFa="پنل همکار درست باز نشد"
      titleEn="Partner workspace didn’t load"
      descriptionFa="بارگذاری این صفحه با خطا روبه‌رو شد. دوباره تلاش کنید یا به پیشخوان همکار برگردید."
      descriptionEn="We couldn’t load this partner page. Try again or return to your partner dashboard."
      actions={[
        { href: "/partner/panel", labelFa: "پیشخوان همکار", labelEn: "Partner Panel", variant: "outline" },
        { href: "/", labelFa: "خانه", labelEn: "Home", variant: "ghost" },
      ]}
    />
  );
}
