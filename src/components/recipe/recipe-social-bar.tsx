"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChefHat, CloudCheck, Flame, Image as ImageIcon, Star } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { useToast } from "@/hooks/use-toast";
import { logCookCompletion, saveCookNote } from "@/lib/kitchen-activity";
import { toPersianDigits } from "@/lib/design/numbers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export interface RecipeSocialBarProps {
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  initialCookCount: number;
  initialRatingAverage: number;
  initialRatingCount: number;
}

type RatingsApiResponse = {
  average?: number;
  count?: number;
  cookCount?: number;
  userRating?: {
    stars: number;
    reviewNote: string | null;
    photoUrl: string | null;
  } | null;
};

export function RecipeSocialBar({
  recipeSlug,
  variationSlug,
  titleFa,
  titleEn,
  variationFa,
  variationEn,
  vertical,
  initialCookCount,
  initialRatingAverage,
  initialRatingCount,
}: RecipeSocialBarProps) {
  const { isFa } = useLanguage();
  const { toast } = useToast();
  const pathname = usePathname();
  const socialUi = (UI as Record<string, Record<string, string> | undefined>).social;

  const label = (key: string, faFallback: string, enFallback: string): string => {
    const picked = socialUi?.[isFa ? `${key}_fa` : `${key}_en`];
    return picked || (isFa ? faFallback : enFallback);
  };

  const formatNum = (val: number | string) => {
    const str = String(val);
    return isFa ? toPersianDigits(str) : str;
  };

  const [cookCount, setCookCount] = useState(initialCookCount);
  const [ratingAverage, setRatingAverage] = useState(initialRatingAverage);
  const [ratingCount, setRatingCount] = useState(initialRatingCount);
  const [userStars, setUserStars] = useState<number | null>(null);
  const [hoverStars, setHoverStars] = useState<number | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [signInPrompt, setSignInPrompt] = useState(false);

  const [cookedLogged, setCookedLogged] = useState(false);
  const [cookSubmitting, setCookSubmitting] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [localCookId, setLocalCookId] = useState<string | null>(null);
  const [cloudCookId, setCloudCookId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [photoUrlInput, setPhotoUrlInput] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const qs = variationSlug ? `?variation=${encodeURIComponent(variationSlug)}` : "";
    void fetch(`/api/recipes/${encodeURIComponent(recipeSlug)}/ratings${qs}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as RatingsApiResponse;
        if (controller.signal.aborted) return;
        if (typeof data.average === "number") setRatingAverage(data.average);
        if (typeof data.count === "number") setRatingCount(data.count);
        if (typeof data.cookCount === "number") setCookCount(data.cookCount);
        if (data.userRating && typeof data.userRating.stars === "number") {
          setUserStars(data.userRating.stars);
        }
      })
      .catch(() => {
        /* keep server-rendered initial counts */
      });
    return () => controller.abort();
  }, [recipeSlug, variationSlug]);

  async function onCookClick() {
    if (cookSubmitting) return;
    setCookSubmitting(true);

    const logged = logCookCompletion(
      {
        recipeSlug,
        variationSlug,
        titleFa,
        titleEn,
        variationFa,
        variationEn,
        vertical,
      },
      { skipCloudSync: true },
    );
    setLocalCookId(logged.id);
    if (!cookedLogged) {
      setCookCount((prev) => prev + 1);
    }
    setCookedLogged(true);
    setDetailsOpen(true);

    try {
      const res = await fetch("/api/me/cook-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipeSlug,
          variationSlug,
          titleFa,
          titleEn,
          variationFa,
          variationEn,
          vertical,
          cookedAt: logged.cookedAt,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { entry?: { id?: string } };
        if (data.entry?.id) {
          setCloudCookId(data.entry.id);
          setCloudSynced(true);
        }
      }
      toast({ description: label("cooked_logged", "ثبت شد!", "Logged!") });
    } catch {
      toast({ description: label("cooked_logged", "ثبت شد!", "Logged!") });
    } finally {
      setCookSubmitting(false);
    }
  }

  async function onSaveCookDetails(event: React.FormEvent) {
    event.preventDefault();
    if (noteSaving) return;
    setNoteSaving(true);

    const trimmedNote = noteInput.trim();
    const trimmedPhoto = photoUrlInput.trim();
    if (localCookId && trimmedNote) {
      saveCookNote(localCookId, trimmedNote);
    }

    try {
      if (cloudCookId) {
        const res = await fetch("/api/me/cook-log", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: cloudCookId,
            note: trimmedNote || null,
            photoUrl: trimmedPhoto || null,
          }),
        });
        if (!res.ok) {
          toast({ description: label("cook_error", "ثبت پخت با خطا روبه‌رو شد.", "Could not log cook.") });
          return;
        }
        setCloudSynced(true);
      }
      setDetailsOpen(false);
      toast({ description: label("cooked_logged", "ثبت شد!", "Logged!") });
    } catch {
      toast({ description: label("cook_error", "ثبت پخت با خطا روبه‌رو شد.", "Could not log cook.") });
    } finally {
      setNoteSaving(false);
    }
  }

  async function onSelectStars(stars: number) {
    if (ratingSubmitting) return;
    setRatingSubmitting(true);
    setSignInPrompt(false);
    try {
      const res = await fetch(`/api/recipes/${encodeURIComponent(recipeSlug)}/ratings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variationSlug, stars }),
      });
      if (res.status === 401) {
        setSignInPrompt(true);
        toast({
          description: label(
            "sign_in_to_rate",
            "برای ثبت امتیاز وارد حسابتان شوید.",
            "Sign in to rate this recipe.",
          ),
        });
        return;
      }
      if (!res.ok) {
        toast({
          description: label(
            "rating_error",
            "ثبت امتیاز ناموفق بود — دوباره تلاش کنید.",
            "Could not save rating — try again.",
          ),
        });
        return;
      }
      const data = (await res.json()) as { average?: number; count?: number };
      setUserStars(stars);
      if (typeof data.average === "number") setRatingAverage(data.average);
      if (typeof data.count === "number") setRatingCount(data.count);
      toast({
        description: label("rating_saved", "امتیاز شما ثبت شد ✓", "Your rating was saved ✓"),
      });
    } catch {
      toast({
        description: label(
          "rating_error",
          "ثبت امتیاز ناموفق بود — دوباره تلاش کنید.",
          "Could not save rating — try again.",
        ),
      });
    } finally {
      setRatingSubmitting(false);
    }
  }

  const activeStars = hoverStars ?? userStars ?? Math.round(ratingAverage);
  const loginHref = `/login?next=${encodeURIComponent(pathname || `/recipes/${recipeSlug}/${variationSlug}`)}`;

  return (
    <Surface
      variant="raised-sm"
      className="no-print mt-5 bg-cream/95 p-3.5 sm:p-4"
      data-recipe-social-bar=""
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Cook log action & community count */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            size="sm"
            variant={cookedLogged ? "mustard" : "outline"}
            disabled={cookSubmitting}
            onClick={() => void onCookClick()}
            aria-pressed={cookedLogged}
            className={cn("text-xs", isFa && "font-body font-bold")}
          >
            {cookedLogged ? (
              <Check className="h-4 w-4" aria-hidden />
            ) : (
              <ChefHat className="h-4 w-4" aria-hidden />
            )}
            {cookedLogged
              ? label("cooked_logged", "ثبت شد!", "Logged!")
              : label("i_cooked_it", "پختمش!", "I cooked this!")}
          </Button>

          {cookCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
              <Flame className="h-3.5 w-3.5 text-brand-deep" aria-hidden />
              <span className={cn(!isFa && "font-mono")}>
                {formatNum(cookCount)} {label("cooked_count", "نفر این دستور را پختند", "people cooked this")}
              </span>
            </span>
          )}

          {cloudSynced && (
            <span className="inline-flex items-center gap-1 rounded-base border border-border/60 bg-surface px-2 py-0.5 text-[11px] font-medium text-leaf-deep">
              <CloudCheck className="h-3 w-3" aria-hidden />
              {label("cloud_synced", "همگام با حساب", "Cloud synced")}
            </span>
          )}
        </div>

        {/* Interactive 1-5★ Rating picker */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={label("rate_recipe", "امتیاز شما به این دستور", "Rate this recipe")}
            className="inline-flex items-center gap-0.5"
            onMouseLeave={() => setHoverStars(null)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStars;
              return (
                <button
                  key={star}
                  type="button"
                  disabled={ratingSubmitting}
                  onMouseEnter={() => setHoverStars(star)}
                  onFocus={() => setHoverStars(star)}
                  onBlur={() => setHoverStars(null)}
                  onClick={() => void onSelectStars(star)}
                  aria-label={
                    isFa
                      ? `ثبت امتیاز ${toPersianDigits(String(star))} از ۵`
                      : `Rate ${star} out of 5`
                  }
                  aria-pressed={userStars === star}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-base transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
                >
                  <Star
                    className={cn(
                      "h-4 w-4 transition-colors",
                      filled
                        ? "fill-mustard text-ink"
                        : "fill-transparent text-ink-soft/60",
                    )}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-baseline gap-1.5 text-xs">
            {ratingCount > 0 ? (
              <>
                <span className={cn("font-bold text-ink", !isFa && "font-mono")}>
                  {formatNum(ratingAverage.toFixed(1))}
                </span>
                <span className="text-ink-soft">
                  ({formatNum(ratingCount)} {label("ratings_count", "امتیاز", "ratings")})
                </span>
              </>
            ) : (
              <span className="text-ink-soft">
                {label("rate_recipe", "امتیاز شما به این دستور", "Rate this recipe")}
              </span>
            )}
          </div>
        </div>
      </div>

      {signInPrompt && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-2.5 text-xs">
          <span className="text-ink-soft">
            {label("sign_in_to_rate", "برای ثبت امتیاز وارد حسابتان شوید.", "Sign in to rate this recipe.")}
          </span>
          <Link
            href={loginHref}
            className="font-bold text-brand-deep underline underline-offset-4 hover:text-ink"
          >
            {isFa ? "ورود به حساب" : "Sign in"}
          </Link>
        </div>
      )}

      {cookedLogged && detailsOpen && (
        <form
          onSubmit={(e) => void onSaveCookDetails(e)}
          className="mt-3 space-y-2 border-t border-dashed border-line pt-3"
        >
          <p className="text-xs font-semibold text-ink-soft">
            {label("add_details", "افزودن یادداشت یا عکس", "Add note or photo")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              type="text"
              maxLength={240}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={label(
                "add_note_placeholder",
                "یادداشت کوتاه دربارهٔ نتیجهٔ پخت (اختیاری)…",
                "Short note about your cook (optional)…",
              )}
              className="h-9 bg-surface text-xs"
            />
            <div className="relative">
              <ImageIcon
                className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-ink-soft"
                aria-hidden
              />
              <Input
                type="url"
                dir="ltr"
                maxLength={500}
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder={label(
                  "photo_url_placeholder",
                  "لینک عکس نتیجهٔ پخت (https://…)",
                  "Result photo URL (https://…)",
                )}
                className="h-9 bg-surface ps-8 text-xs"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={noteSaving} className="text-xs">
              {noteSaving
                ? label("saving", "در حال ثبت…", "Saving…")
                : label("save_note", "ذخیرهٔ یادداشت", "Save note")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDetailsOpen(false)}
              className="text-xs"
            >
              {isFa ? "بستن" : "Close"}
            </Button>
          </div>
        </form>
      )}
    </Surface>
  );
}
