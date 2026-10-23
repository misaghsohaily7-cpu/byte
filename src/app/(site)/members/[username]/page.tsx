import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPublicMemberProfile } from "@/lib/repositories/usernames";
import { memberProfileHref, normalizeUsername, USERNAME_PATTERN } from "@/lib/username";
import { serializeJsonLd } from "@/lib/seo/jsonld";
import { MemberProfileScreen } from "@/screens/member-profile-screen";

export const dynamic = "force-dynamic";

const getMember = cache(getPublicMemberProfile);

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username: raw } = await params;
  const username = normalizeUsername(raw);
  if (!USERNAME_PATTERN.test(username)) return { title: "Member not found" };
  const member = await getMember(username);
  if (!member) return { title: "Member not found" };
  const title = `${member.name?.trim() || `@${member.username}`} | BYTE`;
  return {
    title,
    description: member.bioEn ?? member.bioFa ?? `Public profile of @${member.username} on BYTE.`,
    alternates: { canonical: memberProfileHref(member.username) },
    openGraph: { title, description: member.bioEn ?? member.bioFa ?? "BYTE public member profile", url: memberProfileHref(member.username) },
  };
}

export default async function MemberPage({ params }: { params: Promise<{ username: string }> }) {
  const { username: raw } = await params;
  const username = normalizeUsername(raw);
  if (!USERNAME_PATTERN.test(username)) notFound();
  const member = await getMember(username);
  if (!member) notFound();

  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: member.name?.trim() || `@${member.username}`,
    alternateName: `@${member.username}`,
    url: `https://byte.food${memberProfileHref(member.username)}`,
    ...(member.avatar ? { image: member.avatar.startsWith("http") ? member.avatar : `https://byte.food${member.avatar}` } : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(person) }} />
      <MemberProfileScreen member={member} />
    </>
  );
}
