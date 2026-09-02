import type { Metadata } from "next";
import { ConstructionScreen } from "@/screens/construction-screen";
import { ContentProvider } from "@/data/client";
import { buildContentSnapshot } from "@/data";
import { PublicShell } from "@/components/layout/public-shell";

/**
 * /404 — root not-found boundary (R2 Batch D: the legacy catch-all is
 * gone, so every unmatched URL lands here). Construction screen + CRUMB.
 *
 * R4a: the chrome moved from the root layout into <PublicShell>, and the
 * root not-found boundary is NOT inside the (site) group — so it mounts
 * the shell itself (header/footer stay alive on 404s, exactly as before).
 */
export const revalidate = 60;

export const metadata: Metadata = {
  title: "صفحه پیدا نشد",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  const content = await buildContentSnapshot();
  return (
    <ContentProvider content={content}>
      <PublicShell>
        <ConstructionScreen />
      </PublicShell>
    </ContentProvider>
  );
}
