import type { Metadata } from "next";
import { ContentNotFound } from "@/components/layout/content-not-found";

export const metadata: Metadata = { title: "دستور پیدا نشد" };

export default function RecipeNotFound() {
  return (
    <ContentNotFound
      message="دستور پیدا نشد"
      errCode="ERR_NO_RECIPE"
      backHref="/recipes"
      backLabel="همهٔ دستورها"
    />
  );
}
