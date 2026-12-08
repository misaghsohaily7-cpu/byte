import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPublicMemberProfile } from "@/lib/repositories/usernames";
import { getUserCookLogSummaryByUsername } from "@/lib/repositories/cook-log";
import { memberProfileHref, normalizeUsername, USERNAME_PATTERN } from "@/lib/username";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { MemberProfileScreen } from "@/screens/member-profile-screen";

export const dynamic = "force-dynamic";

const getMember = cache(getPublicMemberProfile);

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username: raw } = await params;
  const username = normalizeUsername(raw);
  if (!USERNAME_PATTERN.test(username)) notFound();
  const member = await getMember(username);
  if (!member) notFound();
  const displayName = member.name?.trim() || `@${member.username}`;
  return buildPageMetadata({
    title: displayName,
    description: member.bioFa ?? member.bioEn,
    fallbackDescription: `پروفایل عمومی @${member.username} در بایت — دستورها و یادداشت‌های منتشرشده در جامعهٔ بایت.`,
    canonical: memberProfileHref(member.username),
    image: member.avatar,
    imageAlt: displayName,
    ogType: "profile",
  });
}

export default async function MemberPage({ params }: { params: Promise<{ username: string }> }) {
  const { username: raw } = await params;
  const username = normalizeUsername(raw);
  if (!USERNAME_PATTERN.test(username)) notFound();
  const [member, cookSummary] = await Promise.all([
    getMember(username),
    getUserCookLogSummaryByUsername(username),
  ]);
  if (!member) notFound();

  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: member.name?.trim() || `@${member.username}`,
    alternateName: `@${member.username}`,
    url: `https://byte.food${memberProfileHref(member.username)}`,
    ...(member.avatar ? { image: member.avatar.startsWith("http") ? member.avatar : `https://byte.food${member.avatar}` } : {}),
  };

  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: `@${member.username}`, url: memberProfileHref(member.username) },
    ],
    "https://byte.food",
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(person) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <MemberProfileScreen member={member} cookSummary={cookSummary ?? undefined} />
    </>
  );
}
