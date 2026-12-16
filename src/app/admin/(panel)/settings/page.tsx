import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getHomepagePopularityMaps } from "@/lib/homepage-popularity";
import { listTagsWithUsage } from "@/lib/repositories/taxonomy";
import { getLiveUser, isAdminRole, isPanelRole, sessionVersionMatches } from "@/lib/repositories/users";
import { isGatingEnabled } from "@/lib/settings";
import { getNutritionPolicy } from "@/lib/nutrition-policy";
import { getSiteConfig } from "@/lib/site-config";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { AdminSettingsClient } from "@/components/admin/admin-settings-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تنظیمات و کنترل‌سنتر — Admin Settings",
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isPanelRole(live?.role)) redirect("/admin/login");
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  const isAdmin = isAdminRole(live?.role);
  const [gatingEnabled, siteConfig, nutritionPolicy, healthRecipes, smsConfig, popularityMaps, recipeRows, articleRows, adminTags] = await Promise.all([
    isGatingEnabled(),
    isAdmin ? getSiteConfig() : Promise.resolve(null),
    isAdmin ? getNutritionPolicy() : Promise.resolve(null),
    isAdmin
      ? db.recipe.findMany({
          where: {
            OR: [
              { verticalId: "health" },
              { secondaryVerticals: { some: { id: "health" } } },
            ],
          },
          orderBy: [{ published: "desc" }, { updatedAt: "desc" }],
          select: { id: true, slug: true, titleFa: true, titleEn: true, published: true },
        })
      : Promise.resolve([]),
    isAdmin ? getSmsAuthConfig() : Promise.resolve(null),
    isAdmin ? getHomepagePopularityMaps() : Promise.resolve(null),
    isAdmin
      ? db.recipe.findMany({
          where: { published: true, approvalStatus: "approved" },
          orderBy: [{ featured: "desc" }, { updatedAt: "desc" }],
          take: 500,
          select: { slug: true, titleFa: true, titleEn: true, featured: true },
        })
      : Promise.resolve([]),
    isAdmin
      ? db.article.findMany({
          where: { published: true },
          orderBy: [{ updatedAt: "desc" }],
          take: 60,
          select: { slug: true, titleFa: true, titleEn: true },
        })
      : Promise.resolve([]),
    isAdmin ? listTagsWithUsage() : Promise.resolve([]),
  ]);

  const heroCandidates = isAdmin
    ? {
        recipes: recipeRows
          .map((r) => ({
            slug: r.slug,
            titleFa: r.titleFa,
            titleEn: r.titleEn,
            featured: r.featured,
            views: popularityMaps?.recipeViewsBySlug[r.slug] ?? 0,
          }))
          .sort((a, b) => b.views - a.views || Number(b.featured) - Number(a.featured)),
        articles: articleRows
          .map((a) => ({
            slug: a.slug,
            titleFa: a.titleFa,
            titleEn: a.titleEn,
            views: popularityMaps?.articleViewsBySlug[a.slug] ?? 0,
          }))
          .sort((a, b) => b.views - a.views),
      }
    : undefined;

  return (
    <AdminSettingsClient
      email={session?.user?.email ?? ""}
      role={live?.role ?? "user"}
      sessionVersion={live?.sessionVersion ?? 1}
      gatingEnabled={gatingEnabled}
      isAdmin={isAdmin}
      siteConfig={siteConfig}
      nutritionPolicy={nutritionPolicy}
      healthRecipes={healthRecipes}
      heroCandidates={heroCandidates}
      adminTags={adminTags}
      smsConfig={smsConfig}
      smsKeyConfigured={Boolean(process.env.SMS_API_KEY?.trim())}
      googleConfigured={Boolean(
        process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
      )}
    />
  );
}
