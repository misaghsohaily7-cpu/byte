"use client";

import { SegmentErrorView } from "@/components/system/segment-error-view";

export default function AdminPanelError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <SegmentErrorView
      error={error}
      retry={retry}
      surface="admin"
      variant="panel"
      badgeFa="پنل مدیریت · خطا"
      badgeEn="ADMIN PANEL · ERROR"
      titleFa="بخش مدیریت درست بارگذاری نشد"
      titleEn="This admin view didn’t load"
      descriptionFa="یک خطای غیرمنتظره در بارگذاری این بخش رخ داد. دوباره تلاش کنید یا به پیشخوان مدیریت برگردید."
      descriptionEn="An unexpected error occurred while loading this panel view. Retry or return to the admin dashboard."
      actions={[
        { href: "/admin", labelFa: "پیشخوان مدیریت", labelEn: "Admin Dashboard", variant: "outline" },
        { href: "/", labelFa: "سایت اصلی", labelEn: "View Site", variant: "ghost" },
      ]}
    />
  );
}
