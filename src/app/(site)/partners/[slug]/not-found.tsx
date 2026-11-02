import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = {
  title: "همکار پیدا نشد",
  robots: { index: false, follow: false },
};

export default function PartnerNotFound() {
  return (
    <ContentNotFound
      messageFa="پروفایل همکار پیدا نشد"
      messageEn="Partner profile not found"
      backHref="/partners"
      backLabelFa="دیدن همکاران"
      backLabelEn="Browse partners"
    />
  );
}
