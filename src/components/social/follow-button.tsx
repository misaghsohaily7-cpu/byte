"use client";

import { useContext, useEffect, useState } from "react";
import Link from "next/link";
import { SessionContext } from "next-auth/react";
import { UserCheck, UserPlus } from "lucide-react";
import { UI } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

export type FollowButtonProps = {
  targetType: "creator" | "partner";
  targetId: string;
  initialCount?: number;
  initialFollowing?: boolean;
  size?: "sm" | "default";
  className?: string;
};

/**
 * On-platform Follow toggle for Creator and Partner profiles (Phase 4B).
 *
 * - Renders immediately with SSR/ISR `initialCount` (no session read on server).
 * - Hydrates `following` state via `GET /api/follows` once authenticated.
 * - Optimistically toggles follow state on click, reverting on error.
 * - Guests clicking the button receive a clean sign-in prompt + link.
 */
export function FollowButton({
  targetType,
  targetId,
  initialCount = 0,
  initialFollowing = false,
  size = "default",
  className,
}: FollowButtonProps) {
  const { isFa } = useLanguage();
  const sessionCtx = useContext(SessionContext);
  const session = sessionCtx?.data ?? null;
  const status = sessionCtx?.status ?? "unauthenticated";
  const { toast } = useToast();

  const socialUi = (UI as Record<string, Record<string, string> | undefined>).social;
  const labels = {
    follow: isFa
      ? (socialUi?.follow_fa ?? "دنبال کردن")
      : (socialUi?.follow_en ?? "Follow"),
    following: isFa
      ? (socialUi?.following_fa ?? "دنبال می‌کنید")
      : (socialUi?.following_en ?? "Following"),
    followers: isFa
      ? (socialUi?.followers_fa ?? "دنبال‌کننده")
      : (socialUi?.followers_en ?? "followers"),
    signInPrompt: isFa
      ? "برای دنبال کردن وارد حسابتان شوید."
      : "Sign in to follow on BYTE.",
    signInCta: isFa ? "ورود به حساب" : "Sign in",
    usernamePrompt: isFa
      ? "ابتدا نام کاربری عمومی خود را تکمیل کنید."
      : "Choose your public username first.",
    selfFollowError: isFa
      ? "نمی‌توانید صفحهٔ خودتان را دنبال کنید."
      : "You cannot follow your own profile.",
    rateLimited: isFa
      ? "تعداد درخواست‌ها زیاد است — کمی بعد دوباره تلاش کنید."
      : "Too many requests — try again shortly.",
    genericError: isFa
      ? "ثبت دنبال کردن ناموفق بود — دوباره تلاش کنید."
      : "Could not update follow status — try again.",
  };

  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(Math.max(0, initialCount));
  const [busy, setBusy] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);

  const usernameRequired = status === "authenticated" && !!session?.user?.usernameRequired;
  const signedIn = status === "authenticated" && !usernameRequired;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetch(
      `/api/follows?targetType=${encodeURIComponent(targetType)}&targetId=${encodeURIComponent(targetId)}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { count?: number; following?: boolean };
      })
      .then((data) => {
        if (!data || controller.signal.aborted) return;
        if (typeof data.following === "boolean") setFollowing(data.following);
        if (typeof data.count === "number" && Number.isFinite(data.count)) {
          setCount(Math.max(0, data.count));
        }
      })
      .catch(() => {
        // Keep SSR initial count silently on transient network error
      });
    return () => {
      controller.abort();
    };
  }, [signedIn, targetType, targetId]);

  async function handleClick() {
    if (busy) return;

    if (usernameRequired) {
      toast({ title: labels.usernamePrompt, variant: "destructive" });
      return;
    }

    if (!signedIn) {
      setShowGuestPrompt(true);
      toast({ title: labels.signInPrompt });
      return;
    }

    const prevFollowing = following;
    const prevCount = count;
    const nextFollowing = !prevFollowing;
    const nextCount = Math.max(0, prevCount + (nextFollowing ? 1 : -1));

    setFollowing(nextFollowing);
    setCount(nextCount);
    setBusy(true);

    try {
      const res = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId }),
      });

      if (res.ok) {
        const data = (await res.json()) as { following?: boolean; count?: number };
        if (typeof data.following === "boolean") setFollowing(data.following);
        if (typeof data.count === "number" && Number.isFinite(data.count)) {
          setCount(Math.max(0, data.count));
        }
        return;
      }

      // Revert optimistic update on failure
      setFollowing(prevFollowing);
      setCount(prevCount);

      if (res.status === 401) {
        setShowGuestPrompt(true);
        toast({ title: labels.signInPrompt });
      } else if (res.status === 429) {
        toast({ title: labels.rateLimited, variant: "destructive" });
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          title:
            err.error === "cannot_follow_self"
              ? labels.selfFollowError
              : labels.genericError,
          variant: "destructive",
        });
      }
    } catch {
      setFollowing(prevFollowing);
      setCount(prevCount);
      toast({ title: labels.genericError, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const formattedCount = isFa ? toPersianDigits(count) : String(count);

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <Button
        type="button"
        variant={following ? "mustard" : "default"}
        size={size}
        disabled={busy}
        aria-pressed={following}
        onClick={() => void handleClick()}
        className={cn(
          size === "default" ? "min-h-[48px] px-5" : "min-h-[38px] px-3",
          "gap-2 font-mono text-xs font-bold tracking-wider",
        )}
      >
        {following ? (
          <UserCheck className="size-4 shrink-0" aria-hidden />
        ) : (
          <UserPlus className="size-4 shrink-0" aria-hidden />
        )}
        <span>{following ? labels.following : labels.follow}</span>
        <span
          aria-label={`${formattedCount} ${labels.followers}`}
          className={cn(
            "inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-bold leading-none",
            following
              ? "border-border/50 bg-cream/70 text-ink"
              : "border-surface/40 bg-surface/15 text-surface",
          )}
        >
          {formattedCount}
        </span>
      </Button>

      {showGuestPrompt && !signedIn && (
        <span
          role="status"
          className="inline-flex items-center gap-2 rounded-base border-2 border-border bg-mustard/25 px-3 py-1.5 font-mono text-[11px] text-ink shadow-hard-sm"
        >
          <span>{labels.signInPrompt}</span>
          <Link
            href="/login"
            className="font-bold text-brand-deep underline underline-offset-4 hover:text-brand"
          >
            {labels.signInCta}
          </Link>
        </span>
      )}
    </div>
  );
}
