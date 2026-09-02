import type { Metadata } from "next";
import { Suspense } from "react";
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
  /* ?product= order prefill (R5a item 2) is read via useSearchParams —
     Suspense boundary for static prerendering (same pattern as /shop). */
  return (
    <Suspense
      fallback={
        <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
          <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
            LOADING…
          </p>
        </div>
      }
    >
      <ContactScreen />
    </Suspense>
  );
}
