import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getUserProfile } from "@/lib/repositories/users";
import { listVerticals } from "@/lib/repositories/taxonomy";
import { CreatorProfileClient } from "./creator-profile-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

/**
 * /admin/creator/profile (I2) — the influencer's SELF-SERVICE profile.
 * Reads only the viewer's own row; followers + verified are shown but the
 * save path (PUT /api/admin/creator/profile) cannot change them.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My profile — BYTE",
  robots: { index: false, follow: false },
};

export default async function CreatorProfilePage() {
  const viewer = await getPanelViewer();
  if (!viewer) redirect("/admin/login");
  if (!viewer.creatorEnabled) return <AdminForbidden page="/admin/creator/profile" role={viewer.role} />;
  const [profile, verticals] = await Promise.all([
    getUserProfile(viewer.userId),
    listVerticals(),
  ]);
  if (!profile) redirect("/admin/login");

  return (
    <div className="space-y-4">
      <Link
        href="/admin/creator/profile/verify"
        className="inline-flex min-h-[40px] items-center gap-2 border-2 border-ink bg-mustard px-3 font-mono text-[11px] font-bold uppercase tracking-widest text-ink-on-accent shadow-hard-sm hover:bg-brand-deep hover:text-cream"
      >
        🔍 Get verified
      </Link>
      <CreatorProfileClient
      verticals={verticals}
      profile={{
        name: profile.name,
        instagramHandle: profile.instagramHandle,
        instagramFollowers: profile.instagramFollowers,
        bioFa: profile.bioFa,
        bioEn: profile.bioEn,
        avatar: profile.avatar,
        specialty: profile.specialty,
        isVerified: profile.isVerified,
      }}
      />
    </div>
  );
}
