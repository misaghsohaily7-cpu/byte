import { db } from "@/lib/db";
import { utcDateKey } from "@/lib/analytics/track";
import { isPlaceholderImage } from "@/lib/placeholder-image";

export type AnalyticsContentKind = "recipe" | "article" | "product";
export type SeoMissingField = "metaTitle" | "metaDesc" | "cover" | "titleEn";

export interface AdminDashboardPulse {
  views30d: number;
  views7d: number;
  adClicksTotal: number;
  favoritesTotal: number;
  pendingVerifications: number;
  seoScorePct: number;
}

export interface AdminAnalyticsOverview {
  summary: {
    views30d: number;
    views7d: number;
    uniqueVisitors30d: number;
    adClicksTotal: number;
    activeAdsCount: number;
    favoritesTotal: number;
    publishedComments: number;
    hiddenComments: number;
    ordersTotal: number;
    usersTotal: number;
    newUsers30d: number;
    seoScorePct: number;
  };
  viewsByType: {
    recipe: number;
    article: number;
    product: number;
    creator: number;
  };
  dailySeries: Array<{
    date: string;
    views: number;
    uniqueVisitors: number;
  }>;
  topReferrers: Array<{
    domain: string;
    count: number;
  }>;
  adCampaigns: Array<{
    id: string;
    title: string;
    slot: string;
    active: boolean;
    clickCount: number;
    sponsorName: string | null;
  }>;
  topRecipes: Array<{
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string;
    views: number;
    favorites: number;
    featured: boolean;
  }>;
  topArticles: Array<{
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string;
    views: number;
  }>;
  topProducts: Array<{
    id: string;
    slug: string;
    nameFa: string;
    nameEn: string;
    views: number;
    partnerName: string | null;
    inStock: boolean;
  }>;
  seoAudit: {
    totalPublished: number;
    missingMetaTitle: number;
    missingMetaDesc: number;
    missingCoverImage: number;
    missingEnglishTitle: number;
    issues: Array<{
      kind: AnalyticsContentKind;
      slug: string;
      titleFa: string;
      editHref: string;
      missing: SeoMissingField[];
    }>;
  };
}

function emptyPulse(): AdminDashboardPulse {
  return {
    views30d: 0,
    views7d: 0,
    adClicksTotal: 0,
    favoritesTotal: 0,
    pendingVerifications: 0,
    seoScorePct: 100,
  };
}

async function computeSeoAudit() {
  const [recipes, articles, products] = await Promise.all([
    db.recipe.findMany({
      where: { published: true },
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        image: true,
        featured: true,
        metaTitleFa: true,
        metaDescriptionFa: true,
      },
    }),
    db.article.findMany({
      where: { published: true },
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        cover: true,
        metaTitleFa: true,
        metaDescriptionFa: true,
      },
    }),
    db.product.findMany({
      where: { published: true },
      select: {
        id: true,
        slug: true,
        nameFa: true,
        nameEn: true,
        image: true,
        inStock: true,
        metaTitleFa: true,
        metaDescriptionFa: true,
        partner: { select: { businessName: true } },
      },
    }),
  ]);

  let missingMetaTitle = 0;
  let missingMetaDesc = 0;
  let missingCoverImage = 0;
  let missingEnglishTitle = 0;
  const issues: AdminAnalyticsOverview["seoAudit"]["issues"] = [];

  const checkItem = (
    kind: AnalyticsContentKind,
    slug: string,
    titleFa: string,
    titleEn: string,
    image: string | null | undefined,
    metaTitleFa: string | null,
    metaDescriptionFa: string | null,
    editHref: string,
  ) => {
    const missing: SeoMissingField[] = [];
    if (!metaTitleFa?.trim()) {
      missingMetaTitle += 1;
      missing.push("metaTitle");
    }
    if (!metaDescriptionFa?.trim()) {
      missingMetaDesc += 1;
      missing.push("metaDesc");
    }
    if (!image?.trim() || isPlaceholderImage(image)) {
      missingCoverImage += 1;
      missing.push("cover");
    }
    if (!titleEn?.trim()) {
      missingEnglishTitle += 1;
      missing.push("titleEn");
    }
    if (missing.length > 0) {
      issues.push({ kind, slug, titleFa: titleFa || slug, editHref, missing });
    }
  };

  for (const r of recipes) {
    checkItem(
      "recipe",
      r.slug,
      r.titleFa,
      r.titleEn,
      r.image,
      r.metaTitleFa,
      r.metaDescriptionFa,
      `/admin/recipes/${encodeURIComponent(r.slug)}/edit?tab=seo`,
    );
  }
  for (const a of articles) {
    checkItem(
      "article",
      a.slug,
      a.titleFa,
      a.titleEn,
      a.cover,
      a.metaTitleFa,
      a.metaDescriptionFa,
      `/admin/articles/${encodeURIComponent(a.id)}/edit`,
    );
  }
  for (const p of products) {
    checkItem(
      "product",
      p.slug,
      p.nameFa,
      p.nameEn,
      p.image,
      p.metaTitleFa,
      p.metaDescriptionFa,
      `/admin/products/${encodeURIComponent(p.id)}/edit`,
    );
  }

  const totalPublished = recipes.length + articles.length + products.length;
  const totalChecks = totalPublished * 4;
  const failedChecks = missingMetaTitle + missingMetaDesc + missingCoverImage + missingEnglishTitle;
  const seoScorePct = totalChecks === 0 ? 100 : Math.max(0, Math.round(((totalChecks - failedChecks) / totalChecks) * 100));

  issues.sort((a, b) => b.missing.length - a.missing.length || a.slug.localeCompare(b.slug));

  return {
    recipes,
    articles,
    products,
    seoAudit: {
      totalPublished,
      missingMetaTitle,
      missingMetaDesc,
      missingCoverImage,
      missingEnglishTitle,
      issues: issues.slice(0, 30),
    },
    seoScorePct,
  };
}

export async function getAdminDashboardPulse(): Promise<AdminDashboardPulse> {
  try {
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86_400_000);
    const thirtyDaysAgo = new Date(todayStart.getTime() - 29 * 86_400_000);

    const [
      daily30,
      daily7,
      rawToday,
      adSum,
      favoritesTotal,
      pendingVerifications,
      seo,
    ] = await Promise.all([
      db.pageViewDaily.aggregate({ where: { date: { gte: thirtyDaysAgo } }, _sum: { views: true } }),
      db.pageViewDaily.aggregate({ where: { date: { gte: sevenDaysAgo } }, _sum: { views: true } }),
      db.pageView.count({ where: { date: { gte: todayStart } } }),
      db.adCampaign.aggregate({ _sum: { clickCount: true } }).catch(() => ({ _sum: { clickCount: 0 } })),
      db.favorite.count(),
      db.user.count({ where: { instagramHandle: { not: null }, verificationProof: { not: null }, isVerified: false } }),
      computeSeoAudit(),
    ]);

    return {
      views30d: (daily30._sum.views ?? 0) + rawToday,
      views7d: (daily7._sum.views ?? 0) + rawToday,
      adClicksTotal: adSum._sum.clickCount ?? 0,
      favoritesTotal,
      pendingVerifications,
      seoScorePct: seo.seoScorePct,
    };
  } catch {
    return emptyPulse();
  }
}

export async function getAdminAnalyticsOverview(days = 30): Promise<AdminAnalyticsOverview> {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86_400_000);
  const fromDate = new Date(todayStart.getTime() - (days - 1) * 86_400_000);

  const [
    seoBundle,
    dailyRows,
    rawTodayRows,
    adCampaigns,
    favoriteGroups,
    favoritesTotal,
    publishedComments,
    hiddenComments,
    ordersTotal,
    usersTotal,
    newUsers30d,
  ] = await Promise.all([
    computeSeoAudit(),
    db.pageViewDaily.findMany({
      where: { date: { gte: fromDate } },
      select: {
        entityType: true,
        entityId: true,
        date: true,
        views: true,
        uniqueVisitors: true,
        topReferrers: true,
      },
    }),
    db.pageView.findMany({
      where: { date: { gte: todayStart } },
      select: {
        entityType: true,
        entityId: true,
        date: true,
        referrer: true,
        sessionHash: true,
      },
    }),
    db.adCampaign
      .findMany({
        orderBy: [{ clickCount: "desc" }, { priority: "asc" }],
        take: 12,
        select: { id: true, title: true, slot: true, active: true, clickCount: true, sponsorName: true },
      })
      .catch(() => []),
    db.favorite.groupBy({
      by: ["contentId"],
      where: { contentType: "recipe" },
      _count: { _all: true },
    }),
    db.favorite.count(),
    db.comment.count({ where: { status: "published" } }),
    db.comment.count({ where: { status: "hidden" } }),
    db.shopOrder.count(),
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: fromDate } } }),
  ]);

  const dailyBuckets = new Map<string, { views: number; visitors: number }>();
  for (let i = 13; i >= 0; i -= 1) {
    const key = utcDateKey(new Date(todayStart.getTime() - i * 86_400_000));
    dailyBuckets.set(key, { views: 0, visitors: 0 });
  }

  const referrerTotals = new Map<string, number>();
  const viewsByType = { recipe: 0, article: 0, product: 0, creator: 0 };
  const entityViews = new Map<string, number>();
  let views30d = 0;
  let views7d = 0;
  let uniqueVisitors30d = 0;

  const rolledKeys = new Set<string>();
  const sevenDayKey = utcDateKey(sevenDayBoundary(sevenDaysAgo));

  function sevenDayBoundary(d: Date) {
    return d;
  }

  for (const row of dailyRows) {
    const dayKey = utcDateKey(row.date);
    rolledKeys.add(`${row.entityType}|${row.entityId}|${dayKey}`);
    views30d += row.views;
    uniqueVisitors30d += row.uniqueVisitors;
    if (dayKey >= sevenDayKey) views7d += row.views;

    if (row.entityType in viewsByType) {
      viewsByType[row.entityType as keyof typeof viewsByType] += row.views;
    }
    const entityKey = `${row.entityType}:${row.entityId}`;
    entityViews.set(entityKey, (entityViews.get(entityKey) ?? 0) + row.views);

    const bucket = dailyBuckets.get(dayKey);
    if (bucket) {
      bucket.views += row.views;
      bucket.visitors += row.uniqueVisitors;
    }

    const refs = Array.isArray(row.topReferrers)
      ? (row.topReferrers as Array<{ domain?: string; count?: number }>)
      : [];
    for (const r of refs) {
      if (r?.domain && typeof r.count === "number") {
        referrerTotals.set(r.domain, (referrerTotals.get(r.domain) ?? 0) + r.count);
      }
    }
  }

  const todaySessions = new Set<string>();
  for (const row of rawTodayRows) {
    const dayKey = utcDateKey(row.date);
    if (rolledKeys.has(`${row.entityType}|${row.entityId}|${dayKey}`)) continue;
    views30d += 1;
    views7d += 1;
    todaySessions.add(row.sessionHash);
    if (row.entityType in viewsByType) {
      viewsByType[row.entityType as keyof typeof viewsByType] += 1;
    }
    const entityKey = `${row.entityType}:${row.entityId}`;
    entityViews.set(entityKey, (entityViews.get(entityKey) ?? 0) + 1);

    const bucket = dailyBuckets.get(dayKey);
    if (bucket) {
      bucket.views += 1;
    }
    const domain = row.referrer?.trim() || "direct";
    referrerTotals.set(domain, (referrerTotals.get(domain) ?? 0) + 1);
  }
  uniqueVisitors30d += todaySessions.size;
  const todayBucket = dailyBuckets.get(utcDateKey(todayStart));
  if (todayBucket) {
    todayBucket.visitors += todaySessions.size;
  }

  const favMap = new Map<string, number>();
  for (const g of favoriteGroups) {
    favMap.set(g.contentId, g._count._all);
  }

  const topRecipes = seoBundle.recipes
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      titleFa: r.titleFa,
      titleEn: r.titleEn,
      views: (entityViews.get(`recipe:${r.id}`) ?? 0) + (entityViews.get(`recipe:${r.slug}`) ?? 0),
      favorites: (favMap.get(r.slug) ?? 0) + (favMap.get(r.id) ?? 0),
      featured: r.featured,
    }))
    .sort((a, b) => b.views - a.views || b.favorites - a.favorites || Number(b.featured) - Number(a.featured))
    .slice(0, 10);

  const topArticles = seoBundle.articles
    .map((a) => ({
      id: a.id,
      slug: a.slug,
      titleFa: a.titleFa,
      titleEn: a.titleEn,
      views: (entityViews.get(`article:${a.id}`) ?? 0) + (entityViews.get(`article:${a.slug}`) ?? 0),
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);

  const topProducts = seoBundle.products
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      views: (entityViews.get(`product:${p.id}`) ?? 0) + (entityViews.get(`product:${p.slug}`) ?? 0),
      partnerName: p.partner?.businessName ?? null,
      inStock: p.inStock,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);

  const topReferrers = Array.from(referrerTotals.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const adClicksTotal = adCampaigns.reduce((acc, c) => acc + c.clickCount, 0);
  const activeAdsCount = adCampaigns.filter((c) => c.active).length;

  return {
    summary: {
      views30d,
      views7d,
      uniqueVisitors30d,
      adClicksTotal,
      activeAdsCount,
      favoritesTotal,
      publishedComments,
      hiddenComments,
      ordersTotal,
      usersTotal,
      newUsers30d,
      seoScorePct: seoBundle.seoScorePct,
    },
    viewsByType,
    dailySeries: Array.from(dailyBuckets.entries()).map(([date, val]) => ({
      date,
      views: val.views,
      uniqueVisitors: val.visitors,
    })),
    topReferrers,
    adCampaigns,
    topRecipes,
    topArticles,
    topProducts,
    seoAudit: seoBundle.seoAudit,
  };
}
