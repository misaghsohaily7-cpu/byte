import { getVerticals } from "@/data";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePartnerPageUser } from "@/lib/partner-guard";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { PartnerApplyForm } from "./apply-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "همکاری با بایت — Partner application",
  robots: { index: false, follow: false },
};

/**
 * /partner/apply (PHASE 3A) — public partner application.
 * Anonymous visitors bounce to login with a callbackUrl; users who ALREADY
 * have a Partner row (any status) go to /partner. The form itself is the
 * bilingual retro client component below.
 */
export default async function PartnerApplyPage() {
  const viewer = await requirePartnerPageUser("/partner/apply");
  const existing = await getPartnerByUserId(viewer.userId);
  if (existing) {
    redirect("/partner");
  }
  return <PartnerApplyForm userName={viewer.name ?? ""} verticals={await getVerticals()} />;
}
