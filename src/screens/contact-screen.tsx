"use client";

/**
 * /contact — PING.BYTE (R2: real server route — metadata lives in the page;
 * this screen stays the client half: form state, validation, toasts).
 * Channels grid (real mailto + demo social keys) · PING.SYS demo form with
 * inline validation + fake async + toast · META.SYS side panel.
 * No backend per spec — the form honestly says so.
 * R5a item 2: ?product=slug (from the pantry detail CTA) prefills the
 * message with an honest order intent — the chip is clearable and the
 * prefill never clobbers typed text.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Instagram, Mail, Package, Twitter, X, Youtube } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getProductBySlug, type Product } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { SpecBadge } from "@/components/retro/spec-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const EMAIL_TO = "hello@byte.food";
const MESSAGE_MAX = 500;

type Errors = { name?: string; email?: string; message?: string };

export function ContactScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.contact as Record<string, string>;
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  /* ---- order prefill (?product=slug from /shop/:slug CTA) ----
     Derived during RENDER (no effect-setState): the chip is a pure
     function of the ?product= param against the content snapshot. */
  const productParam = searchParams.get("product");
  const orderProduct = useMemo(() => {
    if (!productParam) return undefined;
    const p = getProductBySlug(productParam);
    return p && p.published ? p : undefined;
  }, [productParam]);
  /** typed text is never clobbered by a late prefill (render-readable) */
  const [messageDirty, setMessageDirty] = useState(false);

  /* render-time adjustment (AuthScreen precedent) — prefill the message
     once per product, only when the user hasn't typed anything yet */
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (orderProduct && prefilledFor !== orderProduct.slug) {
    setPrefilledFor(orderProduct.slug);
    if (!messageDirty) {
      setMessage((cur) => cur || orderIntent(orderProduct, isFa));
    }
  }

  /** clears the chip; the message survives only if the user edited it.
      prefilledFor is deliberately LEFT as-is: during the one render frame
      before router.replace drops ?product=, orderProduct is still truthy —
      resetting the key here would instantly re-prefill. Cross-page CTA
      clicks remount this screen anyway (fresh state → fresh prefill). */
  function clearOrder() {
    setMessage((cur) => (messageDirty ? cur : ""));
    router.replace("/contact", { scroll: false });
  }

  const Arrow = isFa ? ArrowLeft : ArrowRight;

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = t(ui, "form_err_name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t(ui, "form_err_email");
    if (message.trim().length < 10) next.message = t(ui, "form_err_message");
    return next;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSending(true);
    // demo pipeline: no backend per spec — pretend to ping, then clear.
    window.setTimeout(() => {
      setSending(false);
      setSent(true);
      toast({ description: t(ui, "form_ok") });
      setName("");
      setEmail("");
      setMessage("");
      window.setTimeout(() => setSent(false), 2500);
    }, 600);
  }

  function socialPing(label: string) {
    toast({ description: `${label} — ${t(ui, "social_soon")}` });
  }

  const socials = [
    { id: "instagram", icon: Instagram },
    { id: "twitter", icon: Twitter },
    { id: "youtube", icon: Youtube },
  ] as const;

  const metaRows = [
    { value: ui.reply_value, label: t(ui, "reply_label") },
    { value: ui.lang_value, label: t(ui, "lang_label") },
    { value: ui.tz_value, label: t(ui, "tz_label") },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: t(ui, "title") }]} />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl">
            {t(ui, "title")}
          </h1>
          <p className="mt-5 max-w-[62ch] text-base leading-8 text-ink-soft sm:text-lg sm:leading-9">
            {t(ui, "sub")}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {metaRows.map((row) => (
              <SpecBadge key={row.label} label={row.label} value={row.value} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- channels ---------------- */}
      <section aria-label={t(ui, "channels_title")} className="border-b-2 border-ink bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.channels_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {t(ui, "channels_title")}
          </h2>

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {/* email — the real channel */}
            <a
              href={`mailto:${EMAIL_TO}?subject=${encodeURIComponent("PING // BYTE")}`}
              aria-label={t(ui, "email_aria")}
              className="group flex flex-col border-2 border-ink bg-cream p-5 shadow-hard hover-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span
                aria-hidden
                className="inline-flex h-10 w-10 items-center justify-center border-2 border-ink bg-brand text-surface"
              >
                <Mail className="h-5 w-5" />
              </span>
              <span className="mt-4 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
                {t(ui, "email_label")}
              </span>
              <span dir="ltr" className="mt-1 font-mono text-sm font-bold text-start">
                {EMAIL_TO}
              </span>
              <span className="mt-2 text-xs leading-5 text-ink-soft">{t(ui, "email_desc")}</span>
              <Arrow
                aria-hidden
                className="mt-auto size-4 self-end text-brand transition-transform duration-150 group-hover:scale-125"
              />
            </a>

            {/* socials — demo keys */}
            {socials.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => socialPing(t(ui, `social_${id}`))}
                className="group flex cursor-pointer flex-col border-2 border-ink bg-cream p-5 text-start shadow-hard hover-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <span
                  aria-hidden
                  className="inline-flex h-10 w-10 items-center justify-center border-2 border-ink bg-surface"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="mt-4 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
                  @BYTE
                </span>
                <span className="mt-1 font-display text-sm font-bold">
                  {t(ui, `social_${id}`)}
                </span>
                <span
                  aria-hidden
                  className="mt-auto self-end font-mono text-[9px] tracking-widest text-ink-soft/60"
                >
                  DEMO.SYS
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- ping form + meta panel ---------------- */}
      <section aria-label={t(ui, "form_title")} className="bg-cream">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.form_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "form_title")}
            </h2>

            {/* order chip — the ?product= prefill source, always clearable */}
            {orderProduct && (
              <div
                role="status"
                className="mt-4 flex max-w-2xl flex-wrap items-center gap-2 border-2 border-ink bg-mustard/25 px-3 py-2"
              >
                <Package className="h-4 w-4 shrink-0 text-crust" aria-hidden />
                <span className="font-mono text-[10px] uppercase tracking-widest text-crust">
                  {t(ui, "order_chip")}:
                </span>
                <span className="font-display text-sm font-bold">
                  {isFa ? orderProduct.name_fa : orderProduct.name_en}
                </span>
                <button
                  type="button"
                  onClick={clearOrder}
                  aria-label={t(ui, "order_clear")}
                  className="ms-auto inline-flex items-center gap-1 border-2 border-ink bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <X className="h-3 w-3" aria-hidden />
                  {t(ui, "order_clear")}
                </button>
              </div>
            )}

            <form onSubmit={onSubmit} noValidate className="mt-7 max-w-2xl space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ping-name" className="font-mono text-[11px] uppercase tracking-widest">
                    {t(ui, "form_name")}
                  </Label>
                  <Input
                    id="ping-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t(ui, "form_name_ph")}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "ping-name-err" : undefined}
                    className="rounded-none border-2 border-ink bg-surface font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                  />
                  {errors.name && (
                    <p id="ping-name-err" className="font-mono text-[11px] font-bold text-brand">
                      {errors.name}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ping-email" className="font-mono text-[11px] uppercase tracking-widest">
                    {t(ui, "form_email")}
                  </Label>
                  <Input
                    id="ping-email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t(ui, "form_email_ph")}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "ping-email-err" : undefined}
                    className="rounded-none border-2 border-ink bg-surface text-start font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                  />
                  {errors.email && (
                    <p id="ping-email-err" className="font-mono text-[11px] font-bold text-brand">
                      {errors.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor="ping-message" className="font-mono text-[11px] uppercase tracking-widest">
                    {t(ui, "form_message")}
                  </Label>
                  <span
                    dir="ltr"
                    className={cn(
                      "font-mono text-[10px] tracking-widest",
                      message.length > MESSAGE_MAX ? "font-bold text-brand" : "text-ink-soft",
                    )}
                  >
                    {message.length}/{MESSAGE_MAX}
                  </span>
                </div>
                <Textarea
                  id="ping-message"
                  value={message}
                  onChange={(e) => {
                    setMessageDirty(true);
                    setMessage(e.target.value.slice(0, MESSAGE_MAX + 40));
                  }}
                  placeholder={t(ui, "form_message_ph")}
                  rows={6}
                  maxLength={MESSAGE_MAX + 40}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? "ping-message-err" : undefined}
                  className="rounded-none border-2 border-ink bg-surface font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                />
                {errors.message && (
                  <p id="ping-message-err" className="font-mono text-[11px] font-bold text-brand">
                    {errors.message}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <RetroButton
                  type="submit"
                  tone="primary"
                  disabled={sending}
                  className="font-mono text-xs"
                >
                  {sending ? (
                    <span className="inline-flex items-center gap-2">
                      {t(ui, "form_sending")}
                      <span aria-hidden className="inline-block h-3 w-1.5 animate-blink bg-surface" />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      {sent ? <Check className="h-4 w-4" aria-hidden /> : null}
                      {t(ui, "form_send")}
                    </span>
                  )}
                </RetroButton>
                <RetroButton
                  type="button"
                  tone="ghost"
                  className="font-mono text-xs"
                  onClick={() => {
                    setName("");
                    setEmail("");
                    setMessage("");
                    setErrors({});
                    setMessageDirty(false);
                  }}
                >
                  {t(ui, "form_reset")}
                </RetroButton>
              </div>

              <p className="border-2 border-dashed border-ink/30 bg-surface px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {t(ui, "form_demo_note")}
              </p>
            </form>
          </div>

          {/* meta side panel */}
          <aside className="no-print lg:sticky lg:top-24 lg:self-start">
            <div className="border-2 border-ink bg-ink p-5 text-cream shadow-hard-lg">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
                {ui.meta_kicker}
              </p>
              <dl className="mt-4 space-y-3">
                {metaRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-baseline justify-between gap-3 border-b border-cream/15 pb-2 last:border-0 last:pb-0"
                  >
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-cream/60">
                      {row.label}
                    </dt>
                    <dd dir="ltr" className="font-mono text-sm font-bold text-mustard">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <div aria-hidden className="mt-6 hidden justify-center lg:flex">
              <PixelCrumb size={96} />
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

/** Honest order-intent prefill — names the product, asks for facts, promises nothing. */
function orderIntent(product: Product, isFa: boolean): string {
  const name = isFa ? product.name_fa : product.name_en;
  return isFa
    ? `سلام! می‌خواهم «${name}» را سفارش بدهم. لطفاً موجودی، قیمت نهایی و روش ارسال را بگویید.`
    : `Hi! I'd like to order "${name}". Please share availability, the final price and shipping options.`;
}
