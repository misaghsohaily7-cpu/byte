import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getUserRole, isPanelRole } from "@/lib/repositories/users";
import { AdminLoginForm } from "./admin-login-form";

/**
 * /admin/login — staff-only gate page (R4a). Public login at /login stays
 * untouched; this is the admin surface's own utilitarian entry.
 * Already-signed-in staff are bounced straight to /admin.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (userId && isPanelRole(await getUserRole(userId))) {
    redirect("/admin");
  }
  return <AdminLoginForm />;
}
