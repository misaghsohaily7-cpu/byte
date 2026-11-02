import type { Metadata } from "next";
import { Suspense } from "react";
import { TagsIndexScreen } from "@/screens/tags-index-screen";

/**
 * /tags — the tag registry index (R6 STEP C). Until now only /tags/:slug
 * existed; the mobile menu sheet's TAGS row needed a real destination, so
 * the index route is here. Server metadata only — the body is the client
 * screen (language-toggle aware, like every other index).
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "برچسب‌ها",
  description:
    "همهٔ برچسب‌های بایت — دستورها، یادداشت‌ها و ابزارهای ثبت‌شده در بایگانی.",
  alternates: { canonical: "/tags" },
  openGraph: {
    title: "برچسب‌ها | BYTE",
    description: "همهٔ برچسب‌های بایت در یک پرونده.",
    url: "/tags",
  },
};

export default function TagsIndexPage() {
  return (
    <Suspense fallback={<div aria-busy="true" className="min-h-[45vh] flex-1 bg-cream" />}>
      <TagsIndexScreen />
    </Suspense>
  );
}
