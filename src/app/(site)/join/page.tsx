import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { findReferrerByCode } from "@/lib/repositories/referrals";
import { formatFollowers } from "@/lib/creator-format";
import { normalizeInviteCode } from "@/lib/referral/generate-invite-code";
import { JoinClient } from "./join-client";
import { JoinRefStore } from "./join-ref-store";

/**
 * /join?ref=CODE (I7) — the invite landing page. A valid code resolving to a
 * VERIFIED influencer renders the invite; anything else (missing/invalid/
 * unverified) redirects to the generic signup. No code is ever echoed back
 * unvalidated.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "دعوت به بایت · You're invited to BYTE",
  alternates: { canonical: "/join" },
  robots: { index: false, follow: true },
};

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.ref) ? sp.ref[0] : sp.ref;
  if (!raw) redirect("/register");

  const code = normalizeInviteCode(raw);
  const referrer = await findReferrerByCode(code);
  if (!referrer) redirect("/register");

  const followers = formatFollowers(referrer.instagramFollowers);
  const registerHref = `/register?ref=${encodeURIComponent(code)}`;
  const displayName = referrer.name ?? `@${referrer.instagramHandle}`;

  return (
    <>
      <JoinRefStore code={code} />
      <JoinClient
        displayName={displayName}
        avatar={referrer.avatar}
        instagramHandle={referrer.instagramHandle}
        followers={followers}
        registerHref={registerHref}
      />
    </>
  );
}
