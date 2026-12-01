"use client";

/**
 * CommentsSection (R5a item 4) — the public retro comment band.
 *
 * Mounted on /log/:slug (article) and /recipes/:slug/:variation pages.
 * - Lists PUBLISHED comments only (GET /api/comments) — what the API
 *   returns is exactly what the moderation surface approved.
 * - Login-gated posting: signed-out readers get an honest gate card.
 * - ROLE-BASED DEFAULT STATUS (owner rule): staff posts go live instantly;
 *   plain-reader posts land "hidden" and the UI says so — no fake success.
 * - Rate limit feedback (429) and server errors surface as mono strips.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { LoaderCircle, MessageCircle } from "lucide-react";
import { UI } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { animateMotion, prefersReducedMotion } from "@/lib/motion";
import { readCommentsResponse, type PublicComment } from "@/lib/comments";
import { cn } from "@/lib/utils";

type CommentTarget = "article" | "variation";

type CommentRow = PublicComment;

type Notice = "published" | "hidden" | "rate_limited" | "error" | null;

const MAX_LEN = 1000;
const FA_DATE_FORMAT = new Intl.DateTimeFormat("fa-IR", {
  year: "numeric",
  month: "long",
  day: "numeric",
});
const EN_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

export function CommentsSection({
  contentType,
  contentId,
}: {
  contentType: CommentTarget;
  contentId: string;
}) {
  const { t, isFa } = useLanguage();
  const ui = UI.comments as Record<string, string>;
  const { data: session, status } = useSession();
  const pathname = usePathname();

  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const fetchComments = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch(
      `/api/comments?contentType=${encodeURIComponent(contentType)}&contentId=${encodeURIComponent(contentId)}`,
      { cache: "no-store", signal },
    );
    return await readCommentsResponse(res);
  }, [contentType, contentId]);

  const load = useCallback(async () => {
    try {
      setComments(await fetchComments());
      setLoadFailed(false);
    } catch {
      // Keep the last successful list and show a retry state. A network or
      // server error must never be presented as the true empty state.
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [fetchComments]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchComments(controller.signal).then((rows) => {
      if (!controller.signal.aborted) {
        setComments(rows);
        setLoadFailed(false);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => { controller.abort(); };
  }, [fetchComments]);

  /* R6 STEP B — fresh comments slide in after a successful publish.
     The very first fill stays static: page load must never animate
     content that was already there. Reduced motion → no-op. */
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    const prev = knownIds.current;
    const fresh = prev ? comments.filter((c) => !prev.has(c.id)) : [];
    knownIds.current = new Set(comments.map((c) => c.id));
    if (fresh.length === 0 || prefersReducedMotion()) return;
    const freshIds = new Set(fresh.map((c) => c.id));
    const animations: Animation[] = [];
    const dir = document.documentElement.dir === "rtl" ? -14 : 14;
    document.querySelectorAll<HTMLElement>("[data-comment-id]").forEach((el) => {
      if (!freshIds.has(el.dataset.commentId ?? "")) return;
      const animation = animateMotion(el, [
        { opacity: 0, transform: `translateX(${dir}px)` },
        { opacity: 1, transform: "translateX(0)" },
      ], { duration: 350, easing: "cubic-bezier(0.215, 0.61, 0.355, 1)" });
      if (animation) animations.push(animation);
    });
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => animations.forEach((animation) => animation.cancel());
    media.addEventListener("change", stop);
    return () => {
      media.removeEventListener("change", stop);
      stop();
    };
  }, [comments]);

  /* fresh language toggle → re-localized dates only; comments stay put */
  const dateFormat = isFa ? FA_DATE_FORMAT : EN_DATE_FORMAT;
  const localizedDate = (iso: string) => dateFormat.format(new Date(iso));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType, contentId, text: trimmed }),
      });
      if (res.status === 201) {
        const data = (await res.json()) as { status?: "published" | "hidden" };
        setText("");
        if (data.status === "published") {
          setNotice("published");
          await load();
        } else {
          setNotice("hidden");
        }
      } else if (res.status === 429) {
        setNotice("rate_limited");
      } else {
        setNotice("error");
      }
    } catch {
      setNotice("error");
    } finally {
      setSubmitting(false);
    }
  }

  const usernameRequired = status === "authenticated" && session?.user.usernameRequired;
  const signedIn = status === "authenticated" && !usernameRequired;

  return (
    <section
      aria-label={t(ui, "title")}
      data-reveal
      className="mx-auto mb-14 mt-14 w-full max-w-6xl border-t-2 border-border px-4 pt-8 sm:mb-16 sm:px-6"
    >
      {/* header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-pixel text-[9px] tracking-widest text-ink-soft">
            {t(ui, "kicker")}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold">
            {t(ui, "title")}
            <span className="ms-3 align-middle font-mono text-xs font-bold text-brand-deep">
              {loading || loadFailed ? "—" : comments.length} {t(ui, "count")}
            </span>
          </h2>
        </div>
        <MessageCircle className="h-5 w-5 text-ink-soft" aria-hidden />
      </div>

      {/* list */}
      {loading ? (
        <p className="mt-6 flex items-center gap-2 font-mono text-xs text-ink-soft">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
          {t(ui, "loading")}
        </p>
      ) : loadFailed ? (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-dashed border-brand bg-surface p-5">
          <p className="font-mono text-xs text-ink">{t(ui, "load_error")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
          >
            {t(ui, "retry")}
          </Button>
        </div>
      ) : comments.length === 0 ? (
        <p className="mt-6 rounded-base border-2 border-dashed border-border/50 bg-surface p-5 font-mono text-xs text-ink-soft">
          {t(ui, "empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {comments.map((c, idx) => (
            <li
              key={c.id}
              data-comment-id={c.id}
              className="surface-raised p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider text-ink-soft">
                  #{comments.length - idx}
                </span>
                {c.authorUsername && c.authorHref ? (
                  <Link href={c.authorHref} dir="ltr" className="font-mono text-sm font-bold text-brand-deep underline decoration-dotted underline-offset-4 hover:text-brand">
                    @{c.authorUsername}
                  </Link>
                ) : (
                  <span className="font-display text-sm font-bold">{c.authorName}</span>
                )}
                {c.isStaff && (
                  <Badge variant="mustard" size="xs" className="font-bold">
                    {t(ui, "staff_badge")}
                  </Badge>
                )}
                <time
                  dateTime={c.createdAt}
                  className="ms-auto font-mono text-[10px] text-ink-soft"
                >
                  {localizedDate(c.createdAt)}
                </time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-ink">
                {c.text}
              </p>
            </li>
          ))}
        </ul>
      )}

      {/* notice strips */}
      {notice && (
        <p
          role="status"
          className={cn(
            "mt-5 rounded-base border-2 p-3 font-mono text-xs shadow-hard-sm",
            notice === "published" && "border-leaf bg-surface text-ink",
            notice === "hidden" && "border-border bg-mustard/30 text-ink",
            notice === "rate_limited" && "border-brand bg-surface text-ink",
            notice === "error" && "border-brand bg-surface text-brand-deep",
          )}
        >
          {notice === "published" && t(ui, "published_notice")}
          {notice === "hidden" && t(ui, "hidden_notice")}
          {notice === "rate_limited" && t(ui, "rate_limited")}
          {notice === "error" && t(ui, "error")}
        </p>
      )}

      {/* composer / gate */}
      {signedIn ? (
        <form onSubmit={submit} className="kb-aware mt-6 surface-raised p-4">
          <label
            htmlFor={`comment-text-${contentType}-${contentId}`}
            className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft"
          >
            {t(ui, "form_label")}
          </label>
          <Textarea
            id={`comment-text-${contentType}-${contentId}`}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))}
            placeholder={t(ui, "placeholder")}
            rows={4}
            maxLength={MAX_LEN}
            className="mt-2 bg-cream font-mono text-sm leading-6"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] text-ink-soft">
              {text.length}/{MAX_LEN} {t(ui, "char_count")}
            </span>
            <Button type="submit" disabled={submitting || !text.trim()} className="text-xs">
              {submitting ? t(ui, "submitting") : t(ui, "submit")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-dashed border-border/50 bg-surface p-4">
          <p className="font-mono text-xs text-ink-soft">
            {usernameRequired
              ? isFa ? "برای ثبت نظر، اول نام کاربری عمومی‌ات را تکمیل کن." : "Choose your public username before posting a comment."
              : t(ui, "gate")}
          </p>
          <Button asChild className="text-xs">
            <Link href={usernameRequired ? `/account/complete-username?next=${encodeURIComponent(pathname || "/me")}` : "/login"}>
              {usernameRequired ? isFa ? "انتخاب نام کاربری" : "Choose username" : t(ui, "gate_cta")}
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}
