import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { MembersClient } from "@/components/admin/members-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "اعضای بایت کلاب — Admin Members",
  robots: { index: false, follow: false },
};

export default async function AdminMembersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) {
    return <AdminForbidden page="/admin/members" role={live?.role ?? null} />;
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  return (
    <div className="space-y-4">
      <AdminBilingualHeader
        kicker="BYTE CLUB · MEMBERS"
        titleFa="اعضای بایت کلاب"
        titleEn="Members"
        subtitleFa="مدیریت اشتراک‌ها · اعطای دستی · تمدید و لغو"
        subtitleEn="byte club · manual grants · revoke / extend"
      />
      <MembersClient />
    </div>
  );
}
