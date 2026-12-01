import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getUserProfile } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { verificationLevel, VERIFICATION_LEVEL_LABEL } from "@/lib/instagram/verification";
import { VerifyForm } from "./verify-form";

/**
 * /admin/creator/profile/verify (I6) — the influencer's verification request.
 * Shows the current handle + level + last automated check, the proof upload
 * and the review-flow explanation.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify your Instagram — BYTE",
  robots: { index: false, follow: false },
};

const CHECK_LABEL: Record<string, string> = {
  found: "Handle found on Instagram",
  not_found: "Handle not found (you can still be verified by our team)",
  blocked: "Instagram blocked our check (that's fine — our team reviews manually)",
  error: "Check could not complete (that's fine — our team reviews manually)",
};

export default async function CreatorVerifyPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!viewer.creatorEnabled) {
    return <AdminForbidden page="/admin/creator/profile/verify" role={viewer.role} />;
  }

  const profile = await getUserProfile(viewer.userId);
  if (!profile) return null;

  const level = verificationLevel(profile);

  return (
    <div className="mx-auto max-w-xl space-y-6" dir="ltr">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Verify your Instagram</h1>
        <Link href="/admin/creator/profile" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft hover:text-ink">
          ← My profile
        </Link>
      </div>

      {profile.isVerified ? (
        <p className="flex items-center justify-center gap-2 rounded-base border-2 border-leaf-deep bg-leaf/15 p-4 text-center font-mono text-sm text-leaf-deep">
          <BadgeCheck className="size-4 shrink-0" aria-hidden />
          <span>Your account is now verified!</span>
        </p>
      ) : (
        <div className="space-y-2 surface-raised p-4">
          <p className="font-mono text-xs">
            Current handle:{" "}
            <strong dir="ltr">{profile.instagramHandle ? `@${profile.instagramHandle}` : "— none —"}</strong>
          </p>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            Status: {VERIFICATION_LEVEL_LABEL[level]}
          </p>
          {profile.handleCheckResult && (
            <p className="font-mono text-[11px] text-ink-soft">
              {CHECK_LABEL[profile.handleCheckResult] ?? profile.handleCheckResult}
            </p>
          )}
          {profile.verificationNote && (
            <p className="border-2 border-mustard bg-mustard/10 p-2 font-mono text-[11px] text-crust">
              Team note: {profile.verificationNote}
            </p>
          )}
          <p className="pt-1 text-sm leading-6 text-ink-soft">
            To get verified, upload a screenshot of your Instagram profile showing your handle and
            follower count. Our team reviews it and grants the badge.
          </p>
        </div>
      )}

      {!profile.isVerified && <VerifyForm currentProof={profile.verificationProof} />}
    </div>
  );
}
