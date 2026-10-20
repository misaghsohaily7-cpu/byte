import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, Check, Instagram, Users } from "lucide-react";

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
  robots: { index: false, follow: false },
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

      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
        {"// YOU'RE INVITED"}
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
        🎁 {referrer.name ?? `@${referrer.instagramHandle}`} invited you to BYTE
      </h1>
      <p className="mt-2 text-ink-soft">
        Join our community of food creators and publish your recipes.
      </p>

      {/* referrer card */}
      <div className="mt-6 flex flex-wrap items-center gap-4 border-2 border-ink bg-cream p-4 shadow-hard">
        {referrer.avatar ? (
          <img
            src={referrer.avatar}
            alt=""
            width={64}
            height={64}
            className="h-16 w-16 rounded-full border-2 border-ink object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-ink bg-surface-dim font-mono text-xl font-bold">
            {(referrer.name ?? "?").slice(0, 1).toUpperCase()}
          </span>
        )}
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
      </div>

      {/* benefits */}
      <ul className="mt-6 space-y-2">
        {[
          "Fast-track verification",
          "Priority approval for your first recipes",
          "Join a community of food creators",
        ].map((b) => (
          <li key={b} className="flex items-center gap-2 text-sm">
            <span className="flex h-5 w-5 items-center justify-center border-2 border-ink bg-leaf-deep text-surface">
              <Check className="h-3 w-3" aria-hidden />
            </span>
            {b}
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link
          href={registerHref}
          className="flex min-h-[48px] items-center justify-center border-2 border-ink bg-brand px-6 font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          Create your account →
        </Link>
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
