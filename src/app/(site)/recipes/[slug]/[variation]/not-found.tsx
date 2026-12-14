import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "نسخهٔ دستور پیدا نشد" };

export default function VariationNotFound() {
  return (
    <ContentNotFound
      messageFa="نسخهٔ دستور پیدا نشد"
      messageEn="Variation not found"
      backHref="/recipes"
      backLabelFa="همهٔ دستورها"
      backLabelEn="All recipes"
    />
  );
}
