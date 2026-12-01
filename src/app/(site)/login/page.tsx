import type { Metadata } from "next";
import { UI } from "@/data";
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

export default function LoginPage() {
  return <AuthScreen mode="login" />;
}
