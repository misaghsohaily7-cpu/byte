import type { Metadata } from "next";
import { UI } from "@/data";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { AuthScreen } from "@/screens/auth-screen";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.auth as Record<string, string>;
  return buildPageMetadata({
    title: "ثبت‌نام",
    description: ui.register_sub_fa ?? ui.register_sub_en,
    fallbackDescription:
      "ساخت حساب کاربری در بایت برای ذخیرهٔ دستورهای موردعلاقه، فرمول‌ها و دسترسی به آزمایشگاه بایت.",
    canonical: "/register",
    noIndex: true,
    follow: true,
  });
}

export default async function RegisterPage() {
  const smsConfig = await getSmsAuthConfig();
  const googleEnabled =
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()) ||
    process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";

  return <AuthScreen mode="register" googleEnabled={googleEnabled} smsEnabled={smsConfig.enabled} />;
}
