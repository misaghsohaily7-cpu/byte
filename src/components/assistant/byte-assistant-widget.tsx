"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, Send, Sparkles, X } from "lucide-react";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { useLanguage } from "@/context/language-context";
import type { ContentAccessLevel } from "@/data/types";
import type { PublicAssistantConfig } from "@/lib/assistant/config";
import type { AssistantLink, AssistantUpsell } from "@/lib/assistant/engine";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  links?: AssistantLink[];
  upsell?: AssistantUpsell | null;
};

const STARTER_PROMPTS = {
  fa: [
    "هیدراتاسیون مناسب خمیر پیتزا چقدره؟",
    "نسبت استاندارد اسپرسو چیه؟",
    "چطور هزینه هر چانه نان رو حساب کنم؟",
  ],
  en: [
    "What hydration works best for pizza dough?",
    "What is the classic espresso brew ratio?",
    "How do I calculate batch unit cost?",
  ],
} as const;

export function ByteAssistantWidget({
  initialConfig,
}: {
  initialConfig: PublicAssistantConfig;
}) {
  const { isFa, lang } = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<PublicAssistantConfig>(initialConfig);
  const [tier, setTier] = useState<ContentAccessLevel>("public");
  const [visible, setVisible] = useState(initialConfig.enabled);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [justReplied, setJustReplied] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const replyMoodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (replyMoodTimerRef.current !== null) {
        window.clearTimeout(replyMoodTimerRef.current);
      }
    };
  }, []);

  const syncMeta = useCallback(async () => {
    try {
      const res = await fetch("/api/assistant/chat", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        enabled: boolean;
        visible: boolean;
        tier: ContentAccessLevel;
        remaining: number;
        limit: number;
        config?: PublicAssistantConfig;
      };
      setVisible(data.enabled && data.visible);
      setTier(data.tier);
      setRemaining(data.remaining);
      setLimit(data.limit);
      if (data.config) setConfig(data.config);
    } catch {
      /* fail silently — widget stays harmless */
    }
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, open]);

  if (!config.enabled || !visible) return null;

  const title = isFa ? config.assistantNameFa : config.assistantNameEn;
  const welcome = isFa ? config.welcomeFa : config.welcomeEn;
  const tierLabel =
    tier === "pro"
      ? "BYTE STUDIO · PRO"
      : tier === "club"
        ? "BYTE LAB"
        : isFa ? "نسخه رایگان" : "FREE";

  async function sendMessage(textToSend?: string) {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || sending) return;

    setInput("");
    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: "user", text: prompt };
    setTurns((prev) => [...prev, userTurn]);
    setSending(true);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt, lang, pathname }),
      });
      if (res.status === 429) {
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: isFa
              ? "درخواست‌های پیاپی زیاد بود؛ چند ثانیه صبر کنید و دوباره پیام بدهید."
              : "Too many messages at once — please wait a few seconds.",
          },
        ]);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as {
        reply: string;
        links?: AssistantLink[];
        upsell?: AssistantUpsell | null;
        tier?: ContentAccessLevel;
        remaining?: number;
        limit?: number;
      };
      if (data.tier) setTier(data.tier);
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      if (typeof data.limit === "number") setLimit(data.limit);

      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          links: data.links,
          upsell: data.upsell ?? null,
        },
      ]);
      setJustReplied(true);
      if (replyMoodTimerRef.current !== null) {
        window.clearTimeout(replyMoodTimerRef.current);
      }
      replyMoodTimerRef.current = window.setTimeout(() => {
        setJustReplied(false);
      }, 2400);
    } catch {
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: isFa
            ? "ارسال پیام ناموفق بود؛ لطفاً دوباره تلاش کنید."
            : "Could not reach assistant right now. Please retry.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      dir={isFa ? "rtl" : "ltr"}
      className={cn(
        "no-print fixed bottom-4 start-4 max-md:end-3 max-md:start-auto max-md:bottom-[calc(76px+env(safe-area-inset-bottom))]",
        open ? "z-[45]" : "z-30",
      )}
    >
      {open ? (
        <Surface
          variant="raised"
          className="flex h-[min(28rem,calc(100dvh-14rem))] w-[min(22.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden border-2 border-border bg-cream shadow-hard-lg md:h-[min(32rem,calc(100dvh-7.5rem))] md:w-[min(22.5rem,calc(100vw-2rem))]"
          role="dialog"
          aria-label={title}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-ink px-3.5 py-2.5 text-cream">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <PixelCrumb
                  size={44}
                  variant={sending ? "chef" : "awake"}
                  mood={sending ? "thinking" : justReplied ? "happy" : "idle"}
                  decorative
                  className="-my-1 shrink-0"
                />
                <p className="truncate font-display text-sm font-bold text-cream">{title}</p>
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-mustard">
                <span>{tierLabel}</span>
                {remaining !== null && limit !== null && (
                  <span className="text-cream/70">
                    · {isFa ? `${toPersianDigits(String(remaining))} از ${toPersianDigits(String(limit))}` : `${remaining}/${limit} left`}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isFa ? "بستن دستیار" : "Close assistant"}
              className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-base border border-cream/25 text-cream hover:bg-cream/10"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {/* Messages */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs">
            <div className="rounded-base border border-border/30 bg-surface p-3 leading-6 text-ink">
              <p className="font-semibold">{welcome}</p>
              {turns.length === 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(isFa ? STARTER_PROMPTS.fa : STARTER_PROMPTS.en).map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void sendMessage(sample)}
                      className="cursor-pointer rounded-base border border-border/50 bg-cream px-2 py-1 text-start text-[11px] font-medium text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {turns.map((turn) => (
              <div
                key={turn.id}
                className={cn(
                  "rounded-base border-2 p-2.5 leading-6",
                  turn.role === "user"
                    ? "ms-6 border-border bg-mustard/30 font-semibold text-ink"
                    : "me-2 border-border/40 bg-surface text-ink",
                )}
              >
                <p
                  className={cn(
                    "whitespace-pre-line break-words",
                    turn.role === "assistant" && "text-justify [text-justify:inter-word] [text-align-last:start]",
                  )}
                >
                  {turn.text}
                </p>
                {turn.links && turn.links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {turn.links.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className="rounded-base border border-border bg-cream px-2 py-0.5 text-[11px] font-bold text-brand-deep hover:bg-mustard hover:text-ink-on-accent"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
                {turn.upsell && (
                  <div className="mt-2.5 rounded-base border-2 border-brand-deep bg-brand/10 p-2.5">
                    <p className="flex items-center gap-1 font-display text-xs font-bold text-brand-deep">
                      <Crown className="size-3.5 shrink-0" aria-hidden />
                      {turn.upsell.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-ink-soft">{turn.upsell.body}</p>
                    <Button asChild size="xs" variant="default" className="mt-2 text-[11px]">
                      <Link href={turn.upsell.ctaHref} onClick={() => setOpen(false)}>
                        <Sparkles className="size-3" aria-hidden />
                        {turn.upsell.ctaLabel}
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 rounded-base border border-line bg-surface px-3 py-2 text-ink-soft">
                <PixelCrumb size={28} variant="chef" mood="thinking" decorative className="shrink-0" />
                <span>{isFa ? "کرامب در حال نوشتن پاسخ…" : "Crumb is thinking…"}</span>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-1.5 border-t-2 border-border bg-surface p-2.5"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isFa ? "سؤالتان را بنویسید…" : "Ask your culinary question…"}
              maxLength={500}
              disabled={sending}
              className="h-10 min-w-0 flex-1 bg-cream px-3 text-xs"
            />
            <Button
              type="submit"
              size="icon-sm"
              variant="mustard"
              disabled={sending || !input.trim()}
              aria-label={isFa ? "ارسال پیام" : "Send message"}
              className="size-10 shrink-0"
            >
              <Send className="size-4" aria-hidden />
            </Button>
          </form>
        </Surface>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            void syncMeta();
          }}
          aria-label={title}
          className="byte-assistant-trigger group relative inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-base border-2 border-border bg-ink px-2.5 py-1 text-xs font-bold text-cream shadow-hard-sm transition-colors duration-150 hover:bg-brand-deep hover:text-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:items-end md:gap-2 md:px-3 md:py-1.5"
        >
          <span className="-my-1 shrink-0 md:-mt-5 md:-mb-1">
            <PixelCrumb size={56} variant="awake" mood="idle" decorative className="size-9 md:size-14" />
          </span>
          <span className="font-body md:pb-0.5 max-md:hidden">{isFa ? "دستیار بایت" : "BYTE AI"}</span>
          <span className="font-body md:hidden">{isFa ? "دستیار" : "AI"}</span>
          {tier === "pro" && <Badge variant="mustard" size="xs" className="text-[9px] md:mb-0.5">PRO</Badge>}
        </button>
      )}
    </div>
  );
}
