"use client";

import { Tags, Users, Utensils } from "lucide-react";

import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { formatFollowers } from "@/lib/creator-format";
import type { CreatorPublic } from "../creator-types";

/**
 * CREATOR STATS (I3) — three quiet cards between the hero and the grid.
 * Mobile: two-up wrap (Recipes + Followers) with Specialty full width.
 */
function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 surface-raised p-4">
      <span
        className={
          accent
            ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]"
            : "flex h-10 w-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-surface-dim"
        }
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p dir="ltr" className="font-mono text-2xl font-bold leading-none">{value}</p>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">{label}</p>
      </div>
    </div>
  );
}

export function CreatorStats({
  creator,
  recipeCount,
}: {
  creator: CreatorPublic;
  recipeCount: number;
}) {
  const { getVertical } = useContent();
  const { isFa } = useLanguage();
  const vertical = creator.specialty ? getVertical(creator.specialty) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const followers = formatFollowers(creator.instagramFollowers);
  const specialtyLabel = vertical ? (isFa ? vertical.name_fa : vertical.name_en) : (isFa ? "اعلام نشده" : "Not provided");

  return (
    <section aria-label={isFa ? "اطلاعات سازنده" : "Creator information"} className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard icon={Utensils} label={isFa ? "دستورهای منتشرشده" : "Published recipes"} value={String(recipeCount).padStart(2, "0")} />
        {followers && <StatCard icon={Users} label={isFa ? "دنبال‌کننده‌ها" : "Followers"} value={followers} />}
        <div className="col-span-2 lg:col-span-1" {...(vertical ? color.data : {})}>
          <StatCard icon={Tags} label={isFa ? "حوزهٔ اعلام‌شده" : "Self-reported specialty"} value={specialtyLabel} accent />
        </div>
      </div>
    </section>
  );
}
