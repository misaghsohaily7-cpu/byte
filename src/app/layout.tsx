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
import { KeyboardInsetReporter } from "@/components/system/keyboard-inset";
import "@/lib/env";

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

/**
 * Theme boot script — runs as the FIRST element of <body>, during parse,
 * so <html data-theme> is set BEFORE first paint (zero flash). Priority:
 * stored choice ("byte-theme") → system preference → light. Visuals are
 * CSS-driven off [data-theme]; this only paints the attribute early.
 * (KEY HYGIENE: "byte-theme" is a NEW storage key — existing keys untouched.)
 */
const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('byte-theme');if(t!=='dark'&&t!=='light'){t=(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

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
      <body
        className={`${spaceGrotesk.variable} ${plexMono.variable} ${vazirmatn.variable} ${pressStart2P.variable} antialiased`}
      >
        {/* theme boot — MUST stay the first body child (pre-paint, no flash) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* App Router shell: providers are surface-agnostic (the admin panel
            uses the same NextAuth session context); chrome is per-surface. */}
        <Providers>{children}</Providers>
        {/* R6 STEP C — visualViewport → --byte-kb for .kb-aware forms */}
        <KeyboardInsetReporter />
        <Toaster />
      </body>
    </html>
  );
}
