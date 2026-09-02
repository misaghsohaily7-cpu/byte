import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "یادداشت پیدا نشد" };

export default function ArticleNotFound() {
  return (
    <ContentNotFound
      message="یادداشت پیدا نشد"
      errCode="ERR_NO_ARTICLE"
      backHref="/log"
      backLabel="همهٔ یادداشت‌ها"
    />
  );
}
