import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "روایت پیدا نشد" };

export default function VariationNotFound() {
  return (
    <ContentNotFound
      messageFa="روایت پیدا نشد"
      messageEn="Variation not found"
      backHref="/recipes"
      backLabelFa="همهٔ دستورها"
      backLabelEn="All recipes"
    />
  );
}
