import type { Metadata } from "next";
import { VerifyEmailForm } from "./verify-email-form";

export const metadata: Metadata = { title: "تأیید ایمیل", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  return <VerifyEmailForm />;
}
