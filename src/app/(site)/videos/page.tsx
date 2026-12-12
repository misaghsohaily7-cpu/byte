import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { buildPublicSiteShellSnapshot } from "@/lib/site-content";
import { parseVideoEmbed } from "@/lib/video-embeds";
import { VideosScreen } from "@/screens/videos-screen";
import {
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveListingSeoState } from "@/lib/seo/metadata";

const SITE_URL = "https://byte.food";

export const revalidate = 60;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const listingSeo = resolveListingSeoState("/videos", sp, [
    "platform",
    "vertical",
    "tag",
    "q",
    "pageSize",
    "page-size",
  ]);
  return buildPageMetadata({
    title: "ویدیوها و آموزش‌های تصویری | Videos",
    description:
      "مجموعهٔ ویدیوهای آشپزی، نانوایی، قهوه و شیرینی بایت از یوتیوب، اینستاگرام و آپارات — متصل به دستور پخت‌ها، اخبار و برچسب‌ها.",
    fallbackDescription:
      "تماشای ویدیوهای یوتیوب، اینستاگرام و آپارات بایت متصل به دستور پخت‌ها و مقالات.",
    canonical: listingSeo.canonical,
    noIndex: listingSeo.noIndex,
  });
}

function firstVideoFromRawBlocks(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  for (const entry of raw) {
    if (
      entry &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "video" &&
      typeof (entry as { url?: unknown }).url === "string"
    ) {
      const url = (entry as { url: string }).url.trim();
      if (parseVideoEmbed(url)) return url;
    }
  }
  return null;
}

export default async function VideosPage() {
  const [snapshot, articleVideoRows, recipeVideoRows] = await Promise.all([
    buildPublicSiteShellSnapshot(),
    db.article.findMany({
      where: {
        published: true,
        tags: { some: { slug: "video" } },
      },
      select: { slug: true, bodyFa: true, bodyEn: true },
    }),
    db.recipe.findMany({
      where: {
        published: true,
        approvalStatus: "approved",
        AND: [
          { OR: [{ partnerId: null }, { partner: { status: "approved" } }] },
          {
            OR: [
              { videoUrl: { not: null } },
              { variations: { some: { published: true, videoUrl: { not: null } } } },
            ],
          },
        ],
      },
      select: {
        slug: true,
        videoUrl: true,
        variations: {
          where: { published: true },
          select: { videoUrl: true },
          orderBy: { createdAt: "asc" },
          take: 3,
        },
      },
    }),
  ]);

  const videoUrlByArticleSlug: Record<string, string> = {};
  for (const row of articleVideoRows) {
    const url =
      firstVideoFromRawBlocks(row.bodyFa) ??
      firstVideoFromRawBlocks(row.bodyEn);
    if (url) videoUrlByArticleSlug[row.slug] = url;
  }

  const videoUrlByRecipeSlug: Record<string, string> = {};
  for (const row of recipeVideoRows) {
    const raw =
      row.videoUrl?.trim() ||
      row.variations.map((v) => v.videoUrl?.trim()).find(Boolean) ||
      "";
    if (raw && parseVideoEmbed(raw)) {
      videoUrlByRecipeSlug[row.slug] = raw;
    }
  }

  const videoItems = [
    ...snapshot.articles
      .filter((a) => a.tags.includes("video"))
      .map((a) => ({ name: a.title_fa, url: `/log/${a.slug}`, image: a.cover })),
    ...snapshot.recipes
      .filter((r) => Boolean(videoUrlByRecipeSlug[r.slug]))
      .map((r) => ({ name: r.title_fa, url: `/recipes/${r.slug}`, image: r.image })),
  ];

  const listLd = buildItemListJsonLd(videoItems, SITE_URL, {
    name: "BYTE — ویدیوها | Videos",
  });
  const collectionLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "ویدیوها | BYTE",
    description:
      "ویدیوهای بایت از یوتیوب، اینستاگرام و آپارات متصل به دستورهای پخت و مقاله‌ها.",
    url: "/videos",
    baseUrl: SITE_URL,
    mainEntity: listLd,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "ویدیوها", url: "/videos" },
    ],
    SITE_URL,
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <Suspense fallback={<div aria-busy="true" className="min-h-[55vh] flex-1 bg-cream" />}>
        <VideosScreen
          videoUrlByArticleSlug={videoUrlByArticleSlug}
          videoUrlByRecipeSlug={videoUrlByRecipeSlug}
        />
      </Suspense>
    </>
  );
}
