"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function EditorError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="editor"
      variant="standalone-panel"
      badgeFa="پنل ادیتور · خطا"
      badgeEn="EDITOR PANEL · ERROR"
      titleFa="پنل ادیتور درست بارگذاری نشد"
      titleEn="Editor workspace couldn’t load"
      descriptionFa="بارگذاری محیط ادیتور با خطا مواجه شد. دوباره تلاش کنید یا به پنل کریتور برگردید."
      descriptionEn="Something went wrong while opening the editor workspace. Try again or return to the panel."
      actions={[
        { href: "/creator/panel", labelFa: "پنل محتوا", labelEn: "Content Panel", variant: "outline" },
        { href: "/", labelFa: "خانه", labelEn: "Home", variant: "ghost" },
      ]}
    />
  );
}
