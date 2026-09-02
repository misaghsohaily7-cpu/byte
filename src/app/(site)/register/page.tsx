import type { Metadata } from "next";
import { UI } from "@/data";
import { AuthScreen } from "@/screens/auth-screen";

/**
 * /register — BYTE.ID.SYS sign-up, real server route shell (R2 Batch D).
 * Per-mode metadata is server-rendered; the registration form hydrates
 * inside as a client component (POST /api/auth/register → auto sign-in).
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.auth as Record<string, string>;
  const description = ui.register_sub_fa ?? ui.register_sub_en ?? "";
  return {
    title: "ثبت‌نام",
    description,
    alternates: { canonical: "/register" },
    openGraph: { title: "ثبت‌نام | BYTE", description, url: "/register" },
  };
}

export default function RegisterPage() {
  return <AuthScreen mode="register" />;
}
