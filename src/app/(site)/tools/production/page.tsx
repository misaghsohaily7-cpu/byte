import type { Metadata } from "next";
import { resolveViewer } from "@/lib/membership";
import { ProductionWorkbench } from "@/components/club/production-workbench";
import { getClubPolicy, getFeaturePolicy, canUseClubFeature } from "@/lib/club-policy";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "کارگاه تولید بایت حرفه‌ای — BYTE Pro",
  description: "مقایسهٔ سناریوهای تولید، محاسبهٔ هزینهٔ مواد و تهیهٔ برگهٔ تولید.",
  alternates: { canonical: "/tools/production" },
  robots: { index: false, follow: true },
};

export default async function ProductionToolsPage() {
  const [viewer, policy] = await Promise.all([resolveViewer(), getClubPolicy()]);
  const feature = getFeaturePolicy(policy, "production-workbench");
  const canEdit = canUseClubFeature(feature, viewer.accessLevel, viewer.entitlementSnapshot, { type: "feature", key: "production-workbench" });
  return <ProductionWorkbench canEdit={canEdit} signedIn={Boolean(viewer.userId)} />;
}
