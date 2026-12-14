"use client";

/**
 * CommentsSection (R5a item 4 + Phase 4B) — the public retro comment band.
 *
 * Mounted on /log/:slug (article) and /recipes/:slug/:variation pages.
 * - Lists PUBLISHED comments only (GET /api/comments), grouped into clean
 *   1-level threads with optional safe cook-result photo thumbnails.
 * - Login-gated posting: signed-out readers get an honest gate card.
 * - Trusted-user auto-publish: panel/creator/partner, verified email/SMS, or
 *   users with ≥1 CookLog publish immediately; others land "hidden" honestly.
 * - Rate limit feedback (429), validation errors, and server errors surface as
 *   mono strips.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Camera, CornerDownLeft, LoaderCircle, MessageCircle, X } from "lucide-react";
import { UI } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { animateMotion, prefersReducedMotion } from "@/lib/motion";
import {
  groupCommentThreads,
  readCommentsResponse,
  type PublicComment,
} from "@/lib/comments";
import { toPersianDigits } from "@/lib/design/numbers";
import { isSafeMediaUrl } from "@/lib/safe-media-url";
import { isSafeOutboundUrlSyntax } from "@/lib/ssrf-syntax";
import { cn } from "@/lib/utils";

type CommentTarget = "article" | "variation";

type CommentRow = PublicComment;

type Notice =
  | "published"
  | "hidden"
  | "rate_limited"
  | "invalid_photo_url"
  | "invalid_parent"
  | "error"
  | null;

type ReplyTarget = {
  id: string;
  authorLabel: string;
};

const MAX_LEN = 1000;
const MAX_PHOTO_LEN = 500;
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

function isSafeClientPhotoUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PHOTO_LEN) return false;
  if (!isSafeMediaUrl(trimmed)) return false;
  if (trimmed.startsWith("/")) return true;
  return isSafeOutboundUrlSyntax(trimmed);
}

export function CommentsSection({
  contentType,
  contentId,
  initialComments,
}: {
  contentType: CommentTarget;
  contentId: string;
  initialComments?: CommentRow[];
}) {
  const { t, isFa } = useLanguage();
  const ui = UI.comments as Record<string, string>;
  const socialUi = (UI as Record<string, Record<string, string> | undefined>).social;
  const { data: session, status } = useSession();
  const pathname = usePathname();

  const [comments, setComments] = useState<CommentRow[]>(initialComments ?? []);
  const [loading, setLoading] = useState(initialComments === undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const copy = {
    reply: isFa
      ? (socialUi?.reply_fa ?? "پاسخ")
      : (socialUi?.reply_en ?? "Reply"),
    replyingTo: isFa
      ? (socialUi?.replying_to_fa ?? "در پاسخ به")
      : (socialUi?.replying_to_en ?? "Replying to"),
    cancelReply: isFa
      ? (socialUi?.cancel_reply_fa ?? "لغو پاسخ")
      : (socialUi?.cancel_reply_en ?? "Cancel reply"),
    addPhoto: isFa ? "افزودن عکس پخت" : "Add cook photo",
    hidePhoto: isFa ? "بستن فیلد عکس" : "Hide photo field",
    photoLabel: isFa
      ? "لینک عکس نتیجه پخت (اختیاری)"
      : "Cook result photo URL (optional)",
    photoPlaceholder: isFa
      ? (socialUi?.photo_url_placeholder_fa ?? "https://... لینک مستقیم عکس نتیجه پخت")
      : (socialUi?.photo_url_placeholder_en ?? "https://... direct photo URL"),
    photoAlt: isFa ? "عکس نتیجه پخت" : "Cook result photo",
    invalidPhoto: isFa
      ? "لینک عکس معتبر نیست — فقط آدرس امن https یا مسیر آپلود بایت پذیرفته می‌شود."
      : "Invalid photo URL — only safe https URLs or BYTE upload paths are allowed.",
    invalidParent: isFa
      ? "امکان ثبت پاسخ برای این دیدگاه وجود ندارد."
      : "Cannot reply to this comment.",
  };

  const fetchComments = useCallback(
    async (signal?: AbortSignal) => {
      const res = await fetch(
        `/api/comments?contentType=${encodeURIComponent(contentType)}&contentId=${encodeURIComponent(contentId)}`,
        { cache: "no-store", signal },
      );
      return await readCommentsResponse(res);
    },
    [contentType, contentId],
  );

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
    if (initialComments !== undefined) return;
    const controller = new AbortController();
    void fetchComments(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setComments(rows);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [fetchComments, initialComments]);

  const threads = useMemo(() => groupCommentThreads(comments), [comments]);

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
      const animation = animateMotion(
        el,
        [
          { opacity: 0, transform: `translateX(${dir}px)` },
          { opacity: 1, transform: "translateX(0)" },
        ],
        { duration: 350, easing: "cubic-bezier(0.215, 0.61, 0.355, 1)" },
      );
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
  const formatCount = (n: number) => (isFa ? toPersianDigits(n) : String(n));

  const trimmedPhoto = photoUrl.trim();
  const photoInvalid = trimmedPhoto.length > 0 && !isSafeClientPhotoUrl(trimmedPhoto);

  function startReply(comment: CommentRow) {
    const authorLabel = comment.authorUsername
      ? `@${comment.authorUsername}`
      : comment.authorName;
    setReplyTo({ id: comment.id, authorLabel });
    setNotice(null);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    if (trimmedPhoto && !isSafeClientPhotoUrl(trimmedPhoto)) {
      setNotice("invalid_photo_url");
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const payload: {
        contentType: CommentTarget;
        contentId: string;
        text: string;
        parentId?: string;
        photoUrl?: string;
      } = {
        contentType,
        contentId,
        text: trimmed,
      };
      if (replyTo) payload.parentId = replyTo.id;
      if (trimmedPhoto) payload.photoUrl = trimmedPhoto;

      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 201) {
        const data = (await res.json()) as { status?: "published" | "hidden" };
        setText("");
        setPhotoUrl("");
        setShowPhotoInput(false);
        setReplyTo(null);
        if (data.status === "published") {
          setNotice("published");
          await load();
        } else {
          setNotice("hidden");
        }
      } else if (res.status === 429) {
        setNotice("rate_limited");
      } else if (res.status === 400) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (errBody.error === "invalid_photo_url") setNotice("invalid_photo_url");
        else if (errBody.error === "invalid_parent") setNotice("invalid_parent");
        else setNotice("error");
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

  function renderPhoto(url: string | null | undefined, authorName: string) {
    if (!isSafeClientPhotoUrl(url)) return null;
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-block max-w-full overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <img
          src={url}
          alt={`${copy.photoAlt} — ${authorName}`}
          loading="lazy"
          decoding="async"
          className="max-h-56 w-auto max-w-full object-cover"
        />
      </a>
    );
  }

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
              {loading || loadFailed ? "—" : formatCount(comments.length)} {t(ui, "count")}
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
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-dashed border-brand bg-surface p-5"
        >
          <p className="font-mono text-xs text-ink">{t(ui, "load_error")}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            {t(ui, "retry")}
          </Button>
        </div>
      ) : threads.length === 0 ? (
        <p className="mt-6 rounded-base border-2 border-dashed border-border/50 bg-surface p-5 font-mono text-xs text-ink-soft">
          {t(ui, "empty")}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {threads.map(({ parent: c, replies }, idx) => (
            <li key={c.id} data-comment-id={c.id} className="surface-raised p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider text-ink-soft">
                  #{threads.length - idx}
                </span>
                {c.authorUsername && c.authorHref ? (
                  <Link
                    href={c.authorHref}
                    dir="ltr"
                    className="font-mono text-sm font-bold text-brand-deep underline decoration-dotted underline-offset-4 hover:text-brand"
                  >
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

              {renderPhoto(c.photoUrl, c.authorName)}

              {signedIn && (
                <div className="mt-3 flex items-center">
                  <button
                    type="button"
                    onClick={() => startReply(c)}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-base border border-border/60 bg-cream px-2.5 py-1 font-mono text-[11px] font-bold text-ink-soft transition-colors hover:border-border hover:bg-surface-dim hover:text-ink"
                  >
                    <CornerDownLeft className="size-3.5" aria-hidden />
                    {copy.reply}
                  </button>
                </div>
              )}

              {replies.length > 0 && (
                <ul className="mt-4 space-y-2.5 border-s-2 border-border/60 ps-3 sm:ps-4">
                  {replies.map((reply) => (
                    <li
                      key={reply.id}
                      data-comment-id={reply.id}
                      data-parent-id={c.id}
                      className="rounded-base border-2 border-border/60 bg-cream/70 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {reply.authorUsername && reply.authorHref ? (
                          <Link
                            href={reply.authorHref}
                            dir="ltr"
                            className="font-mono text-xs font-bold text-brand-deep underline decoration-dotted underline-offset-4 hover:text-brand"
                          >
                            @{reply.authorUsername}
                          </Link>
                        ) : (
                          <span className="font-display text-xs font-bold">
                            {reply.authorName}
                          </span>
                        )}
                        {reply.isStaff && (
                          <Badge variant="mustard" size="xs" className="font-bold">
                            {t(ui, "staff_badge")}
                          </Badge>
                        )}
                        <time
                          dateTime={reply.createdAt}
                          className="ms-auto font-mono text-[10px] text-ink-soft"
                        >
                          {localizedDate(reply.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-ink">
                        {reply.text}
                      </p>
                      {renderPhoto(reply.photoUrl, reply.authorName)}
                    </li>
                  ))}
                </ul>
              )}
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
            (notice === "error" ||
              notice === "invalid_photo_url" ||
              notice === "invalid_parent") &&
              "border-brand bg-surface text-brand-deep",
          )}
        >
          {notice === "published" && t(ui, "published_notice")}
          {notice === "hidden" && t(ui, "hidden_notice")}
          {notice === "rate_limited" && t(ui, "rate_limited")}
          {notice === "invalid_photo_url" && copy.invalidPhoto}
          {notice === "invalid_parent" && copy.invalidParent}
          {notice === "error" && t(ui, "error")}
        </p>
      )}

      {/* composer / gate */}
      {signedIn ? (
        <form onSubmit={submit} className="kb-aware mt-6 surface-raised p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`comment-text-${contentType}-${contentId}`}
              className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft"
            >
              {t(ui, "form_label")}
            </label>
            {replyTo && (
              <span className="inline-flex items-center gap-1.5 rounded-base border-2 border-border bg-mustard/30 px-2.5 py-1 font-mono text-[11px] font-bold text-ink">
                <span>
                  {copy.replyingTo} {replyTo.authorLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label={copy.cancelReply}
                  className="inline-flex size-5 items-center justify-center rounded-sm hover:bg-border/20"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            )}
          </div>

          <Textarea
            ref={textareaRef}
            id={`comment-text-${contentType}-${contentId}`}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))}
            placeholder={t(ui, "placeholder")}
            rows={4}
            maxLength={MAX_LEN}
            className="mt-2 bg-cream font-mono text-sm leading-6"
          />

          {showPhotoInput && (
            <div className="mt-3 space-y-1.5">
              <label
                htmlFor={`comment-photo-${contentType}-${contentId}`}
                className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft"
              >
                {copy.photoLabel}
              </label>
              <Input
                id={`comment-photo-${contentType}-${contentId}`}
                type="url"
                dir="ltr"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value.slice(0, MAX_PHOTO_LEN))}
                placeholder={copy.photoPlaceholder}
                maxLength={MAX_PHOTO_LEN}
                className="bg-cream font-mono text-xs"
              />
              {photoInvalid && (
                <p className="font-mono text-[11px] text-brand-deep">{copy.invalidPhoto}</p>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[10px] text-ink-soft">
                {formatCount(text.length)}/{formatCount(MAX_LEN)} {t(ui, "char_count")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowPhotoInput((prev) => {
                    if (prev) setPhotoUrl("");
                    return !prev;
                  });
                }}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-base border border-border/60 bg-cream px-2.5 py-1 font-mono text-[11px] font-bold text-ink-soft transition-colors hover:border-border hover:bg-surface-dim hover:text-ink"
              >
                <Camera className="size-3.5" aria-hidden />
                {showPhotoInput ? copy.hidePhoto : copy.addPhoto}
              </button>
            </div>
            <Button
              type="submit"
              disabled={submitting || !text.trim() || photoInvalid}
              className="text-xs"
            >
              {submitting ? t(ui, "submitting") : t(ui, "submit")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-dashed border-border/50 bg-surface p-4">
          <p className="font-mono text-xs text-ink-soft">
            {usernameRequired
              ? isFa
                ? "برای ثبت دیدگاه، ابتدا نام کاربری عمومی خود را تکمیل کنید."
                : "Choose your public username before posting a comment."
              : t(ui, "gate")}
          </p>
          <Button asChild className="text-xs">
            <Link
              href={
                usernameRequired
                  ? `/account/complete-username?next=${encodeURIComponent(pathname || "/me")}`
                  : "/login"
              }
            >
              {usernameRequired
                ? isFa
                  ? "انتخاب نام کاربری"
                  : "Choose username"
                : t(ui, "gate_cta")}
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}
