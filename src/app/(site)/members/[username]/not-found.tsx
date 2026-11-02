import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = {
  title: "پروفایل عضو پیدا نشد",
  robots: { index: false, follow: false },
};

export default function MemberNotFound() {
  return (
    <ContentNotFound
      messageFa="پروفایل عمومی عضو پیدا نشد"
      messageEn="Public member profile not found"
      backHref="/"
      backLabelFa="بازگشت به خانه"
      backLabelEn="Back to BYTE"
    />
  );
}
