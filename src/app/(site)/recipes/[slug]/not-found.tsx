import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "دستور پیدا نشد" };

export default function RecipeNotFound() {
  return (
    <ContentNotFound
      messageFa="دستور پیدا نشد"
      messageEn="Recipe not found"
      backHref="/recipes"
      backLabelFa="همهٔ دستورها"
      backLabelEn="All recipes"
    />
  );
}
