import type { Metadata } from "next";
import { VerifyEmailForm } from "./verify-email-form";

export const metadata: Metadata = {
  title: "تأیید ایمیل",
  alternates: { canonical: "/verify-email" },
  robots: { index: false, follow: true },
};

export default function VerifyEmailPage() {
  return <VerifyEmailForm />;
}
