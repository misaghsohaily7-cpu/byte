import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource/estedad/400.css";
import "@fontsource/estedad/500.css";
import "@fontsource/estedad/600.css";
import "@fontsource/estedad/700.css";
import "@fontsource/estedad/900.css";
import "./globals.css";
import "@/components/brand/byte-logo.css";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/components/system/providers";
import { KeyboardInsetReporter } from "@/components/system/keyboard-inset";
import { PageLoadingCursor } from "@/components/layout/page-loading-cursor";
import { DEFAULT_OG_IMAGE, DEFAULT_SITE_DESCRIPTION } from "@/lib/seo/metadata";
import "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL("https://byte.food"),
  title: {
    default: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    template: "%s | BYTE",
  },
  description: DEFAULT_SITE_DESCRIPTION,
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
    title: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    description: DEFAULT_SITE_DESCRIPTION,
    url: "/",
    siteName: "BYTE",
    type: "website",
    locale: "fa_IR",
    alternateLocale: ["en_US"],
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    description: DEFAULT_SITE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F0E1" },
    { media: "(prefers-color-scheme: dark)", color: "#1A1612" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Theme boot script — loaded before hydration to set the initial theme. Priority:
 * stored choice ("byte-theme") → system preference → light. Visuals are
 * CSS-driven off [data-theme]; this only paints the attribute early.
 * (KEY HYGIENE: "byte-theme" is a NEW storage key — existing keys untouched.)
 */
const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('byte-theme');if(t!=='dark'&&t!=='light'){t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';}document.documentElement.setAttribute('data-theme',t);var c=t==='dark'?'#1A1612':'#F6F0E1';var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++){m[i].setAttribute('content',c);}}catch(e){}})();`;

/**
 * ROOT layout — R4a slim-down.
 *
 * Pre-R4a this layout carried the public chrome (header/footer/shortcuts)
 * AND the content snapshot around every route. The chrome + snapshot now
 * live in the (site) route-group layout / <PublicShell>, so:
 *   - public routes: identical rendering, zero design change
 *   - /admin routes: own utilitarian shell, NO public chrome, NO content
 *     snapshot round-trip (0 content queries on admin renders)
 *
 * The root layer keeps only what BOTH surfaces share: fonts, global
 * providers (session/language/favorites), the toast layer.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // FA is the default language: lang="fa" dir="rtl" until the client says otherwise
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="antialiased">
        <Script id="byte-theme-boot" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* App Router shell: providers are surface-agnostic (the admin panel
            uses the same NextAuth session context); chrome is per-surface. */}
        <Providers>
          <PageLoadingCursor />
          {children}
        </Providers>
        {/* R6 STEP C — visualViewport → --byte-kb for .kb-aware forms */}
        <KeyboardInsetReporter />
        <Toaster />
      </body>
    </html>
  );
}
