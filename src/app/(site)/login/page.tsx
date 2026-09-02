import type { Metadata } from "next";
import { UI } from "@/data";
import { AuthScreen } from "@/screens/auth-screen";

/**
 * /login — BYTE.ID.SYS sign-in, real server route shell (R2 Batch D).
 * Per-mode metadata is server-rendered; the credentials form hydrates
 * inside as a client component. Registration lives at /register.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.auth as Record<string, string>;
  const description = ui.login_sub_fa ?? ui.login_sub_en ?? "";
  return {
    title: "ورود",
    description,
    alternates: { canonical: "/login" },
    openGraph: { title: "ورود | BYTE", description, url: "/login" },
  };
}

export default function LoginPage() {
  return <AuthScreen mode="login" />;
}
