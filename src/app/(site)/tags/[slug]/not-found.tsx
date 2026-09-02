import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "برچسب پیدا نشد" };

export default function TagNotFound() {
  return (
    <ContentNotFound
      message="برچسب پیدا نشد"
      errCode="ERR_NO_TAG"
      backHref="/"
      backLabel="بازگشت"
    />
  );
}
