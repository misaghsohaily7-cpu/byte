import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "برچسب پیدا نشد" };

export default function TagNotFound() {
  return (
    <ContentNotFound
      messageFa="برچسب پیدا نشد"
      messageEn="Tag not found"
      backHref="/tags"
      backLabelFa="دیدن برچسب‌ها"
      backLabelEn="Browse tags"
    />
  );
}
