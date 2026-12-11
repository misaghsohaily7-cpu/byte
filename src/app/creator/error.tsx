"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function CreatorError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="creator"
      variant="standalone-panel"
      badgeFa="پنل کریتور · خطا"
      badgeEn="CREATOR PANEL · ERROR"
      titleFa="پنل کریتور درست بارگذاری نشد"
      titleEn="Creator panel couldn’t load"
      descriptionFa="خطایی هنگام نمایش پنل کریتور رخ داد. دوباره تلاش کنید یا به خانه برگردید."
      descriptionEn="Something went wrong while loading the creator panel. Try again or return home."
      actions={[
        { href: "/creator/panel", labelFa: "پیشخوان کریتور", labelEn: "Creator Panel", variant: "outline" },
        { href: "/", labelFa: "خانه", labelEn: "Home", variant: "ghost" },
      ]}
    />
  );
}
