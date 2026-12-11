import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { ContactScreen } from "@/screens/contact-screen";
import { buildBreadcrumbJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.contact as Record<string, string>;
  return buildPageMetadata({
    title: "تماس",
    description: ui.sub_fa ?? ui.sub_en,
    fallbackDescription:
      "تماس با تحریریه و پشتیبانی بایت برای ارسال پیام، پیشنهاد دستور، پیگیری سفارش و همکاری.",
    canonical: "/contact",
  });
}

export default function ContactPage() {
  const ui = UI.contact as Record<string, string>;
  const pageLd = buildWebPageJsonLd({
    type: "ContactPage",
    name: "تماس با بایت | BYTE",
    description: ui.sub_fa ?? ui.sub_en ?? "",
    url: "/contact",
    baseUrl: "https://byte.food",
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "تماس", url: "/contact" },
    ],
    "https://byte.food",
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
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
    </>
  );
}
