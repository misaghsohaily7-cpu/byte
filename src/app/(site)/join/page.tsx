import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, Check, Gift, Instagram, Users } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { findReferrerByCode } from "@/lib/repositories/referrals";
import { formatFollowers } from "@/lib/creator-format";
import { normalizeInviteCode } from "@/lib/referral/generate-invite-code";
import { JoinRefStore } from "./join-ref-store";

/**
 * /join?ref=CODE (I7) — the invite landing page. A valid code resolving to a
 * VERIFIED influencer renders the invite; anything else (missing/invalid/
 * unverified) redirects to the generic signup. No code is ever echoed back
 * unvalidated.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "You're invited to BYTE",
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

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6" dir="ltr">
      <JoinRefStore code={code} />

      
      <h1 className="mt-2 flex items-center gap-2.5 font-display text-3xl font-bold sm:text-4xl">
        <Gift className="size-8 shrink-0 text-brand-deep" aria-hidden />
        <span>{referrer.name ?? `@${referrer.instagramHandle}`} invited you to BYTE</span>
      </h1>
      <p className="mt-2 text-ink-soft">
        Join our community of food creators and publish your recipes.
      </p>

      {/* referrer card */}
      <Card className="mt-6 bg-cream">
        <CardContent className="flex flex-wrap items-center gap-4 p-4">
          <Avatar className="size-16 shrink-0">
            {referrer.avatar ? <AvatarImage src={referrer.avatar} alt="" /> : null}
            <AvatarFallback className="font-mono text-xl font-bold">
              {(referrer.name ?? "?").slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold">
              {referrer.name ?? `@${referrer.instagramHandle}`}
              <BadgeCheck className="h-4 w-4 text-brand" aria-label="Verified creator" />
            </p>
            <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-soft">
              {referrer.instagramHandle && (
                <span className="inline-flex items-center gap-1">
                  <Instagram className="h-3 w-3" aria-hidden />@{referrer.instagramHandle}
                </span>
              )}
              {followers && (
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" aria-hidden />
                  {followers} followers
                </span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* benefits */}
      <ul className="mt-6 space-y-2">
        {[
          "Fast-track verification",
          "Priority approval for your first recipes",
          "Join a community of food creators",
        ].map((b) => (
          <li key={b} className="flex items-center gap-2 text-sm">
            <span className="flex h-5 w-5 items-center justify-center rounded-base border-2 border-border bg-leaf-deep text-surface">
              <Check className="h-3 w-3" aria-hidden />
            </span>
            {b}
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button asChild size="lg" variant="default">
          <Link href={registerHref}>
            Create your account →
          </Link>
        </Button>
        <p className="font-mono text-[11px] text-ink-soft">
          Already have an account?{" "}
          <Link href="/login" className="underline hover:text-ink">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
