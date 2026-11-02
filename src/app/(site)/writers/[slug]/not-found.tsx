import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = {
  title: "نویسنده پیدا نشد",
  robots: { index: false, follow: false },
};

export default function WriterNotFound() {
  return (
    <ContentNotFound
      messageFa="پروفایل نویسنده پیدا نشد"
      messageEn="Writer profile not found"
      backHref="/log"
      backLabelFa="دیدن مقاله‌ها"
      backLabelEn="Browse articles"
    />
  );
}
