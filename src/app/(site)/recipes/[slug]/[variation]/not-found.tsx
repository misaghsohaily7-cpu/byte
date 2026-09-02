import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "روایت پیدا نشد" };

export default function VariationNotFound() {
  return (
    <ContentNotFound
      message="روایت پیدا نشد"
      errCode="ERR_NO_VARIATION"
      backHref="/recipes"
      backLabel="همهٔ دستورها"
    />
  );
}
