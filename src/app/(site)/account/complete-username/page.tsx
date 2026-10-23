import type { Metadata } from "next";
import { CompleteUsernameScreen } from "@/screens/complete-username-screen";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose your BYTE username",
  robots: { index: false, follow: false },
};

export default function CompleteUsernamePage() {
  return <CompleteUsernameScreen />;
}
