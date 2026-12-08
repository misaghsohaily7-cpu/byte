"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function CookError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="cook"
      variant="cook"
      badgeFa="حالت اجرا · خطا"
      badgeEn="COOK MODE · ERROR"
      titleFa="حالت اجرای دستور بارگذاری نشد"
      titleEn="Guided recipe mode couldn’t load"
      descriptionFa="مشکلی در بارگذاری مراحل دستور پیش آمد. دوباره تلاش کنید یا به فهرست دستورها برگردید."
      descriptionEn="Something went wrong while loading the guided steps. Try again or return to recipes."
      actions={[
        { href: "/recipes", labelFa: "دستورها", labelEn: "Recipes", variant: "outline" },
        { href: "/", labelFa: "خانه", labelEn: "Home", variant: "ghost" },
      ]}
    />
  );
}
