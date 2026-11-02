import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = {
  title: "سازنده پیدا نشد",
  robots: { index: false, follow: false },
};

export default function CreatorNotFound() {
  return (
    <ContentNotFound
      messageFa="پروفایل سازنده پیدا نشد"
      messageEn="Creator profile not found"
      backHref="/recipes"
      backLabelFa="دیدن دستورها"
      backLabelEn="Browse recipes"
    />
  );
}
