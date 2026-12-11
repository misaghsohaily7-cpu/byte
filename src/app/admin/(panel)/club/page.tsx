import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAssistantConfig } from "@/lib/assistant/config";
import { getAssistantUsageTodayAsync } from "@/lib/assistant/engine";
import { getClubExperience } from "@/lib/club-experience";
import { listAdminCoupons } from "@/lib/repositories/coupons";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { ClubGrowthAdmin } from "@/components/admin/club-growth-admin";
import { ClubPolicyClient } from "@/components/admin/club-policy-client";
import { CouponsAdminPanel } from "@/components/admin/coupons-admin-panel";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "بایت کلاب — Admin BYTE CLUB", robots: { index: false, follow: false } };

export default async function AdminClubPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/club" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");

  const [clubExperience, assistantConfig, usageToday, coupons] = await Promise.all([
    getClubExperience(),
    getAssistantConfig(),
    getAssistantUsageTodayAsync(),
    listAdminCoupons(),
  ]);
  const providerStatus = {
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openaiKeyConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };

  return (
    <div className="space-y-5">
      <AdminBilingualHeader
        kicker="MEMBERSHIP CONTROL · OWNER ONLY"
        titleFa="مدیریت اشتراک، چالش و چت‌بات بایت کلاب"
        titleEn="BYTE CLUB"
        subtitleFa="کنترل سطح دسترسی پلن‌ها، چالش ماهانه، مزایای فروش و تنظیمات چت‌بات هوشمند"
        subtitleEn="Control tool access, monthly club challenge, conversion perks and BYTE AI chatbot."
        actions={
          <Button asChild variant="mustard" size="sm" className="font-body text-xs font-bold">
            <Link href="/admin/tools">مدیریت ابزارها · Tools Policy</Link>
          </Button>
        }
      />
      <ClubGrowthAdmin
        initialExperience={clubExperience}
        initialAssistant={assistantConfig}
        providerStatus={providerStatus}
        usageToday={usageToday}
      />
      <CouponsAdminPanel initialCoupons={coupons} />
      <div dir="ltr">
        <ClubPolicyClient />
      </div>
    </div>
  );
}
