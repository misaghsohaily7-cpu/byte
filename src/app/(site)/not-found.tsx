import type { Metadata } from "next";
import { ConstructionScreen } from "@/screens/construction-screen";

export const metadata: Metadata = {
  title: "صفحه پیدا نشد · Page not found",
  robots: { index: false, follow: false },
};

/**
 * (site) route-group not-found boundary: renders inside SiteLayout's
 * ContentProvider + PublicShell (<main id="byte-main">), so ConstructionScreen
 * omits its own outer <main>.
 */
export default function SiteNotFound() {
  return <ConstructionScreen embedded />;
}
