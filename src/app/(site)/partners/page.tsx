import type { Metadata } from "next";
import { getApprovedPartners } from "@/data";
import { PartnersIndexScreen } from "@/screens/partners-index-screen";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "همکاران بایت — BYTE Partners",
  description: "همکاران و برندهای تأییدشده برای نمایش عمومی در بایت.",
  alternates: { canonical: "/partners" },
};

/** Public directory. The server projection contains approved partners only. */
export default async function PartnersIndexPage() {
  const partners = await getApprovedPartners();
  return <PartnersIndexScreen partners={partners} />;
}
