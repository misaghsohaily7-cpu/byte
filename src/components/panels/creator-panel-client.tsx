"use client";

import Link from "next/link";
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Eye,
  FilePen,
  Gem,
  ListVideo,
  Medal,
  PenLine,
  Plus,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { CreatorStatusBadge } from "@/components/admin/creator-status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { formatCount } from "@/lib/creator-format";
import type { CreatorStats } from "@/lib/influencer-access";
import { TIER_BENEFITS, TIER_CONFIG, type ActivityTier } from "@/lib/tiers/tier-types";

export interface CreatorPanelRecipeRow {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  published: boolean;
  approvalStatus: string;
}

export interface CreatorPanelPlaylistRow {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  published: boolean;
  hasPending: boolean;
  itemCount: number;
}

export interface CreatorPanelRequirementRow {
  key: string;
  label: string;
  met: boolean;
  have: string | number;
  need: string | number;
}

export function CreatorPanelClient({
  displayName,
  avatar,
  isVerified,
  handle,
  stats,
  totalViews,
  tier,
  nextTier,
  requirements,
  graceUntil,
  recipes,
  playlists,
  canManagePlaylists,
  hasCreatorTools,
}: {
  displayName: string;
  avatar: string | null;
  isVerified: boolean;
  handle: string | null;
  stats: CreatorStats;
  totalViews: number;
  tier: ActivityTier;
  nextTier: ActivityTier | null;
  requirements: CreatorPanelRequirementRow[];
  graceUntil: string | null;
  recipes: CreatorPanelRecipeRow[];
  playlists: CreatorPanelPlaylistRow[];
  canManagePlaylists: boolean;
  hasCreatorTools: boolean;
}) {
  const { dir, isFa, text, num } = useAdminLang();

  return (
    <div dir={dir} className="space-y-6">
      {/* ── خوش‌آمدگویی ── */}
      <section className="surface-raised p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="size-16 shrink-0 shadow-hard-sm">
            {avatar ? <AvatarImage src={avatar} alt={displayName} /> : null}
            <AvatarFallback className="font-display text-xl font-bold text-ink-soft">
              {displayName.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep" dir="ltr">
              BYTE · CREATOR PANEL
            </p>
            <h1 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold">
              {text(`خوش آمدید، ${displayName}!`, `Welcome back, ${displayName}!`)}
              {isVerified && (
                <BadgeCheck className="size-5 text-brand-deep" aria-label={text("کریتور تأییدشده", "Verified creator")} />
              )}
            </h1>
            <p className="mt-1 font-body text-xs text-ink-soft">
              <span dir="ltr" className="font-mono font-semibold">
                {handle
                  ? `@${handle}`
                  : hasCreatorTools
                    ? text("بدون آیدی عمومی (از پروفایل تنظیم کنید)", "No public handle yet (set in Profile)")
                    : text("حساب تحریریه و کریتور بایت", "BYTE Editorial & Creator Account")}
              </span>
              {" · "}
              {num(stats.published)} {text("منتشرشده", "published")} · {num(stats.awaiting)} {text("در صف بررسی", "in review")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="mustard" size="sm" className="gap-1.5 font-body text-xs font-bold">
              <Link href={hasCreatorTools ? "/admin/creator/recipes/new" : "/admin/recipes/new"}>
                <Plus className="size-4" aria-hidden />
                {text("ثبت دستور جدید", "New recipe")}
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5 font-body text-xs font-bold">
              <Link href={canManagePlaylists ? "/admin/recipes" : "/admin/creator/recipes"}>
                <PenLine className="size-4" aria-hidden />
                {text("مدیریت دستورها", "My recipes")}
              </Link>
            </Button>
            {canManagePlaylists && (
              <Button asChild variant="outline" size="sm" className="gap-1.5 font-body text-xs font-bold">
                <Link href="/admin/playlists">
                  <ListVideo className="size-4" aria-hidden />
                  {text("پلی‌لیست‌ها", "Playlists")}
                </Link>
              </Button>
            )}
            {handle && (
              <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
                <Link href={`/creators/${handle}`}>{text("پروفایل عمومی", "Public profile")}</Link>
              </Button>
            )}
          </div>
        </div>
        {stats.published > 0 && (
          <p className="mt-4 rounded-base border-2 border-leaf-deep bg-leaf/10 px-3 py-2 font-body text-xs font-semibold text-leaf-deep">
            <CheckCircle2 className="me-1.5 inline size-4" aria-hidden />
            {text(
              `عالی! ${num(stats.published)} دستور شما هم‌اکنون در سایت منتشر شده است.`,
              `Great job! ${stats.published} of your recipes ${stats.published === 1 ? "is" : "are"} live on BYTE.`,
            )}
          </p>
        )}
      </section>

      {/* ── آمار عملکرد ── */}
      <section aria-label={text("آمار دستورهای کریتور", "Creator stats")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <Eye className="size-4 text-brand-deep" aria-hidden />
            {text("کل بازدیدها", "Total views")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold leading-none text-brand-deep">
            {num(formatCount(totalViews))}
          </p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <CheckCircle2 className="size-4 text-leaf-deep" aria-hidden />
            {text("منتشرشده", "Published")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold leading-none text-leaf-deep">
            {num(stats.published)}
          </p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <Clock className="size-4 text-crust" aria-hidden />
            {text("در انتظار تأیید", "Awaiting approval")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold leading-none text-crust">
            {num(stats.awaiting)}
          </p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <FilePen className="size-4 text-ink-soft" aria-hidden />
            {text("پیش‌نویس‌ها", "Drafts")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold leading-none text-ink">
            {num(stats.drafts)}
          </p>
        </Surface>
      </section>

      {/* ── سطح فعالیت (برای حساب‌های دارای ابزار کریتور) ── */}
      {hasCreatorTools && (
        <section aria-label={text("سطح فعالیت کریتور", "Creator activity tier")} className="surface-raised p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Trophy className="size-4 text-brand-deep" aria-hidden />
              {text("سطح فعالیت شما", "Your creator tier")}
            </h2>
            <Badge variant="outline" className={`gap-1 px-2.5 py-1 text-xs ${TIER_CONFIG[tier].chip}`}>
              {tier === "platinum" ? (
                <Gem className="size-3.5" aria-hidden />
              ) : tier === "gold" ? (
                <Trophy className="size-3.5" aria-hidden />
              ) : tier === "silver" ? (
                <Medal className="size-3.5" aria-hidden />
              ) : (
                <Award className="size-3.5" aria-hidden />
              )}
              {TIER_CONFIG[tier].label}
            </Badge>
          </div>

          {graceUntil && (
            <p className="mt-3 rounded-base border-2 border-brand bg-brand/10 p-3 font-body text-xs font-semibold text-brand-deep" role="status">
              {text(
                `برای حفظ سطح ${TIER_CONFIG[tier].label} تا پیش از ${graceUntil.slice(0, 10)} دستور تازه منتشر کنید.`,
                `Keep your ${TIER_CONFIG[tier].label} status by publishing before ${graceUntil.slice(0, 10)}.`,
              )}
            </p>
          )}

          {nextTier ? (
            <div className="mt-4 space-y-2">
              <p className="font-body text-xs font-bold text-ink-soft">
                {text(`پیشرفت تا سطح ${TIER_CONFIG[nextTier].label}`, `Progress to ${TIER_CONFIG[nextTier].label}`)}
              </p>
              <ul className="space-y-1.5">
                {requirements.map((r) => (
                  <li key={r.key} className="flex items-center gap-2 font-body text-xs">
                    <span aria-hidden className={r.met ? "font-bold text-leaf-deep" : "text-ink-soft"}>
                      {r.met ? "✓" : "○"}
                    </span>
                    <span className={r.met ? "font-semibold text-ink" : "text-ink-soft"}>{r.label}</span>
                    <span dir="ltr" className="ms-auto font-mono text-[11px] text-ink-soft">
                      {r.have} / {r.need}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 flex items-center gap-1.5 font-body text-xs font-bold text-brand-deep">
              <Gem className="size-4" aria-hidden />
              {text("شما در بالاترین سطح کریتورهای بایت هستید!", "You are at the top creator tier!")}
            </p>
          )}

          <div className="mt-4 border-t-2 border-line pt-3">
            <p className="font-body text-xs font-bold text-ink-soft">{text("مزایای سطح فعلی", "Your benefits")}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {TIER_BENEFITS[tier].map((b) => (
                <li key={b} className="rounded-base border border-line bg-surface-dim px-2 py-1 font-body text-[11px] text-ink-soft">
                  ✓ {b}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── دستورپخت‌ها و (در صورت دسترسی) پلی‌لیست‌ها ── */}
      <div className={canManagePlaylists ? "grid gap-6 lg:grid-cols-2" : "space-y-6"}>
        <Surface variant="raised" className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3">
            <h2 className="font-display text-lg font-bold">{text("آخرین دستورهای من", "Recent recipes")}</h2>
            <Link
              href={canManagePlaylists ? "/admin/recipes" : "/admin/creator/recipes"}
              className="font-body text-xs font-bold text-brand-deep hover:underline"
            >
              {text("همه دستورها", "View all")}
            </Link>
          </div>
          {recipes.length === 0 ? (
            <AdminEmptyState
              icon={<FilePen className="mx-auto size-7 text-ink-soft" aria-hidden />}
              message={text("هنوز دستوری ثبت نشده است. اولین دستور خودتان را بنویسید.", "No recipes yet — start with “New Recipe”.")}
              className="p-5"
            />
          ) : (
            <ul className="space-y-2.5">
              {recipes.map((recipe) => (
                <li
                  key={recipe.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-cream p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold text-ink">
                      {isFa ? recipe.titleFa || recipe.titleEn || recipe.slug : recipe.titleEn || recipe.titleFa || recipe.slug}
                    </p>
                    <p dir="ltr" className="truncate font-mono text-[10px] text-ink-soft">
                      {recipe.slug}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <CreatorStatusBadge
                      recipe={{
                        published: recipe.published,
                        approvalStatus: recipe.approvalStatus,
                      }}
                    />
                    <Button asChild size="xs" variant="outline" className="font-body text-xs font-bold">
                      <Link href={`/admin/recipes/${recipe.id}/edit`}>{text("ویرایش", "Edit")}</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Surface>

        {canManagePlaylists && (
          <Surface variant="raised" className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3">
              <h2 className="font-display text-lg font-bold">{text("مجموعه‌ها و پلی‌لیست‌ها", "Collections & Playlists")}</h2>
              <Link href="/admin/playlists" className="font-body text-xs font-bold text-brand-deep hover:underline">
                {text("مدیریت پلی‌لیست‌ها", "Manage playlists")}
              </Link>
            </div>
            {playlists.length === 0 ? (
              <AdminEmptyState
                icon={<ListVideo className="mx-auto size-7 text-ink-soft" aria-hidden />}
                message={text("هنوز مجموعه‌ای ساخته نشده است.", "No playlists created yet.")}
                className="p-5"
              />
            ) : (
              <ul className="space-y-2.5">
                {playlists.map((playlist) => (
                  <li
                    key={playlist.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-border bg-cream p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-bold text-ink">
                        {isFa ? playlist.titleFa : playlist.titleEn || playlist.titleFa}
                      </p>
                      <p className="mt-0.5 font-body text-xs text-ink-soft">
                        {num(playlist.itemCount)} {text("مورد", "items")}
                      </p>
                    </div>
                    <Badge variant={playlist.published ? "success" : "mustard"} size="xs">
                      {playlist.published
                        ? playlist.hasPending
                          ? text("منتشرشده (ویرایش در انتظار)", "Live (draft pending)")
                          : text("منتشرشده", "Published")
                        : text("در انتظار انتشار مدیر", "Awaiting admin publish")}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        )}
      </div>

      <Surface variant="flat" className="flex items-start gap-3 border-s-4 border-s-mustard bg-surface p-4 text-sm text-ink-soft">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-deep" aria-hidden />
        <p className="leading-6">
          {text(
            "محدودهٔ دسترسی پنل کریتور: ثبت و ویرایش دستورپخت‌های خودتان، مشاهده آمار و معرفی‌ها، و برای حساب‌های تحریریه مدیریت پلی‌لیست‌ها. تنظیمات کل سایت، ابزارها، تبلیغات و انتشار نهایی در اختیار مدیر اصلی است.",
            "Creator Panel scope: create and edit your own recipes, track analytics and referrals, and manage playlists when editorial access is granted. Site-wide settings, tools, ads and final publication remain admin-only.",
          )}
        </p>
      </Surface>
    </div>
  );
}
