import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAssistantConfig } from "@/lib/assistant/config";
import { getAssistantUsageTodayAsync } from "@/lib/assistant/engine";
import { DEFAULT_CLUB_EXPERIENCE } from "@/lib/club-experience";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { ClubGrowthAdmin } from "@/components/admin/club-growth-admin";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "چت‌بات هوشمند — Admin AI Chatbot",
  robots: { index: false, follow: false },
};

export default async function AdminAssistantPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/assistant" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");

  const [assistantConfig, usageToday] = await Promise.all([
    getAssistantConfig(),
    getAssistantUsageTodayAsync(),
  ]);
  const providerStatus = {
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openaiKeyConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };

  return (
    <div className="space-y-5">
      <AdminBilingualHeader
        kicker="AI ASSISTANT · OWNER ONLY"
        titleFa="تنظیمات چت‌بات هوشمند بایت"
        titleEn="BYTE AI CHATBOT"
        subtitleFa="مدیریت رفتار نسخه رایگان و پرو، سهمیه روزانه، پرامپت‌ها و اتصال به مدل‌های هوش مصنوعی"
        subtitleEn="Configure Free vs Pro behavior, daily quotas, prompts, and LLM providers."
        actions={
          <Button asChild variant="mustard" size="sm" className="font-body text-xs font-bold">
            <Link href="/admin/club">مدیریت بایت کلاب · BYTE Club</Link>
          </Button>
        }
      />
      <ClubGrowthAdmin
        section="assistant"
        initialExperience={DEFAULT_CLUB_EXPERIENCE}
        initialAssistant={assistantConfig}
        providerStatus={providerStatus}
        usageToday={usageToday}
      />
    </div>
  );
}
