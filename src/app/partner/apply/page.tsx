import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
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
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/login?callbackUrl=%2Fpartner%2Fapply");
  }
  const existing = await getPartnerByUserId(userId);
  if (existing) {
    redirect("/partner");
  }
  return <PartnerApplyForm userName={session?.user?.name ?? ""} />;
}
