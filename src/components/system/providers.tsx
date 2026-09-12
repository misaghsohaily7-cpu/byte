"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "@/components/system/theme-provider";
import { LanguageProvider } from "@/context/language-context";
import { FavoritesProvider } from "@/context/favorites-context";
import { CartProvider } from "@/context/cart-context";

/**
 * Global client providers (R2 migration — formerly wrapped inside
 * byte-app's HashRouter shell). LanguageProvider is hydration-safe:
 * the server renders the product default (FA) and the client store
 * flips to the saved language right after hydration.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider>
        <LanguageProvider>
          <FavoritesProvider>
            <CartProvider>{children}</CartProvider>
          </FavoritesProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
