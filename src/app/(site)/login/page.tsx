import type { Metadata } from "next";
import { UI } from "@/data";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { AuthScreen } from "@/screens/auth-screen";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.auth as Record<string, string>;
  return buildPageMetadata({
    title: "ورود",
    description: ui.login_sub_fa ?? ui.login_sub_en,
    canonical: "/login",
    noIndex: true,
    follow: true,
  });
}

export default async function LoginPage() {
  const smsConfig = await getSmsAuthConfig();
  const googleEnabled =
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()) ||
    process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";

  return <AuthScreen mode="login" googleEnabled={googleEnabled} smsEnabled={smsConfig.enabled} />;
}
