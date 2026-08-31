import type { Metadata } from "next";
import { UI } from "@/data";
import { ContactScreen } from "@/screens/contact-screen";

/**
 * /contact — PING.BYTE, real server route (R2 Batch D).
 * The server shell renders metadata; the client screen (form state,
 * validation, toasts) hydrates inside — the owner-spec "client form
 * component" is the screen body.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.contact as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "تماس",
    description,
    alternates: { canonical: "/contact" },
    openGraph: { title: "تماس | BYTE", description, url: "/contact" },
  };
}

export default function ContactPage() {
  return <ContactScreen />;
}
