import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "یادداشت پیدا نشد" };

export default function ArticleNotFound() {
  return (
    <ContentNotFound
      messageFa="یادداشت پیدا نشد"
      messageEn="Article not found"
      backHref="/log"
      backLabelFa="همهٔ یادداشت‌ها"
      backLabelEn="All articles"
    />
  );
}
