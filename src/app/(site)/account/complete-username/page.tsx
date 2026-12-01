import type { Metadata } from "next";
import { CompleteUsernameScreen } from "@/screens/complete-username-screen";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose your BYTE username",
  alternates: { canonical: "/account/complete-username" },
  robots: { index: false, follow: true },
};

export default function CompleteUsernamePage() {
  return <CompleteUsernameScreen />;
}
