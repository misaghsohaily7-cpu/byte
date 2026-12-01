import { cache } from "react";
import { db } from "@/lib/db";

export type PublicMemberProfile = {
  username: string;
  name: string | null;
  avatar: string | null;
  bioFa: string | null;
  bioEn: string | null;
  recipes: Array<{ slug: string; titleFa: string; titleEn: string }>;
  articles: Array<{ slug: string; titleFa: string; titleEn: string }>;
};

/** Update only the caller's public handle. Unique-index races are mapped cleanly. */
export async function setUserUsername(
  userId: string,
  username: string,
): Promise<{ username: string } | "username_taken" | "not_found"> {
  try {
    const row = await db.user.update({
      where: { id: userId },
      data: { username },
      select: { username: true },
    });
    return row.username ? { username: row.username } : "not_found";
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return "username_taken";
    if ((error as { code?: string }).code === "P2025") return "not_found";
    throw error;
  }
}

/** Public projection only: never select email, password, role or private membership data. */
export const getPublicMemberProfile = cache(async (username: string): Promise<PublicMemberProfile | null> => {
  const member = await db.user.findFirst({
    where: { username, isActive: true },
    select: {
      id: true,
      username: true,
      name: true,
      avatar: true,
      bioFa: true,
      bioEn: true,
    },
  });
  if (!member?.username) return null;

  const [recipes, articles] = await Promise.all([
    db.recipe.findMany({
      where: {
        authorId: member.id,
        published: true,
        approvalStatus: "approved",
        OR: [{ partnerId: null }, { partner: { status: "approved" } }],
        variations: { some: { published: true } },
        AND: [{ OR: [{ statusFa: "published" }, { statusEn: "published" }] }],
      },
      orderBy: { updatedAt: "desc" },
      take: 24,
      select: { slug: true, titleFa: true, titleEn: true },
    }),
    db.article.findMany({
      where: {
        authorId: member.id,
        published: true,
        OR: [{ statusFa: "published" }, { statusEn: "published" }],
      },
      orderBy: { updatedAt: "desc" },
      take: 24,
      select: { slug: true, titleFa: true, titleEn: true },
    }),
  ]);

  return {
    username: member.username,
    name: member.name,
    avatar: member.avatar,
    bioFa: member.bioFa,
    bioEn: member.bioEn,
    recipes,
    articles,
  };
});
