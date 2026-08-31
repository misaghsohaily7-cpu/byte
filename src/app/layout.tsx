import type { Metadata, Viewport } from "next";
import { Space_Grotesk, IBM_Plex_Mono, Vazirmatn, Press_Start_2P } from "next/font/google";
import "@fontsource/estedad/400.css";
import "@fontsource/estedad/500.css";
import "@fontsource/estedad/600.css";
import "@fontsource/estedad/700.css";
import "@fontsource/estedad/800.css";
import "@fontsource/estedad/900.css";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/components/system/providers";
import { ContentProvider } from "@/data/client";
import { buildContentSnapshot } from "@/data";
import { KeyShortcuts } from "@/components/system/key-shortcuts";
import { TabTitleSync } from "@/components/system/tab-title";
import { AccountSync } from "@/components/system/account-sync";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { SkipToContent } from "@/components/layout/skip-to-content";

// EN display + body
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-grotesk",
  display: "swap",
});

// ALL numbers, formulas, times, labels
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-mono",
  display: "swap",
});

// FA body
const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  variable: "--font-vazir",
  display: "swap",
});

// Tiny pixel font — badges and loading states ONLY (never nav/body/buttons)
const pressStart2P = Press_Start_2P({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-pixel-face",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://byte.food"),
  title: {
    default: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    template: "%s | BYTE",
  },
  description:
    "BYTE is a bilingual (Persian/English) food & beverage content platform with a genuinely retro digital soul. بایت؛ پلتفرم دوزبانهٔ فرهنگ غذای دیجیتال با روح رترو.",
  keywords: [
    "BYTE",
    "Digital Food Culture",
    "recipes",
    "bakery",
    "pizza",
    "bread",
    "بایت",
    "دستور پخت",
    "نان",
    "پیتزا",
    "فرهنگ غذای دیجیتال",
  ],
  applicationName: "BYTE",
  openGraph: {
    title: "BYTE — Digital Food Culture | دیجیتال فود کالچر",
    description:
      "A bilingual food platform from a parallel universe where 1990s digital culture became modern food culture.",
    url: "/",
    siteName: "BYTE",
    type: "website",
    locale: "fa_IR",
    alternateLocale: ["en_US"],
  },
  twitter: {
    card: "summary_large_image",
    title: "BYTE — Digital Food Culture",
    description:
      "A bilingual food platform with a retro digital soul. بایت؛ دیجیتال فود کالچر.",
    // image auto-injected by src/app/opengraph-image.tsx (file convention)
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#F6F0E1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // R3-M Step 3: content lives in PostgreSQL. ONE snapshot round-trip per
  // render (baked into ISR by revalidate: 60) feeds every client screen.
  const content = await buildContentSnapshot();
  return (
    // FA is the default language: lang="fa" dir="rtl" until the client says otherwise
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body
        className={`${spaceGrotesk.variable} ${plexMono.variable} ${vazirmatn.variable} ${pressStart2P.variable} antialiased`}
      >
        {/* WebSite JSON-LD — wires the /search console into sitelinks search boxes */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "BYTE",
              alternateName: "دیجیتال فود کالچر",
              url: "https://byte.food",
              inLanguage: ["fa", "en"],
              potentialAction: {
                "@type": "SearchAction",
                target: {
                  "@type": "EntryPoint",
                  urlTemplate: "https://byte.food/search?q={search_term_string}",
                },
                "query-input": "required name=search_term_string",
              },
            }),
          }}
        />
        {/* App Router shell (R2): providers + chrome wrap every real route.
            LanguageProvider is hydration-safe — SSR renders FA, the client
            store flips to the saved language right after hydration. */}
        <ContentProvider content={content}>
          <Providers>
            <div className="flex min-h-screen flex-col bg-cream text-ink">
              <SkipToContent />
              <KeyShortcuts />
              {/* live tab-title language switch - document.title only,
                  server metadata (FA) stays untouched for crawlers */}
              <TabTitleSync />
              <Header />
              {/* invisible: one-time sign-in sync for MY_FORMULAS.DAT */}
              <AccountSync />
              <div id="byte-main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
                {children}
              </div>
              <Footer />
              <BackToTop />
            </div>
          </Providers>
        </ContentProvider>
        <Toaster />
      </body>
    </html>
  );
}
