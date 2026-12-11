import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { ContactMessagesClient } from "@/components/admin/contact-messages-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پیام‌ها — Admin Messages",
  robots: { index: false, follow: false },
};

export default async function AdminMessagesPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) {
    return <AdminForbidden page="/admin/messages" role={live?.role ?? null} />;
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  return (
    <div className="space-y-5">
      <AdminBilingualHeader
        kicker="BYTE · INBOX"
        titleFa="پیام‌های تماس"
        titleEn="Contact messages"
        subtitleFa="بررسی، فیلتر، یادداشت‌گذاری و بستن پیام‌های ارسالی کاربران از صفحهٔ تماس با بایت."
        subtitleEn="Review, filter, annotate, and resolve incoming messages sent through the /contact form."
      />
      <ContactMessagesClient />
    </div>
  );
}
