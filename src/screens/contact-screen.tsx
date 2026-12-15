"use client";

/**
 * /contact — PING.BYTE (R2: real server route — metadata lives in the page;
 * this screen stays the client half: form state, validation, and real
 * persistence via POST /api/contact).
 * R5a item 2: ?product=slug (from the pantry detail CTA) prefills the
 * message with an honest order intent — the chip is clearable and the
 * prefill never clobbers typed text.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, Loader2, Mail, Package, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const EMAIL_TO = "hello@byte.food";
const MESSAGE_MAX = 500;

type TopicValue = "general" | "order" | "recipe" | "partnership" | "support";

const TOPIC_OPTIONS: { value: TopicValue; fa: string; en: string }[] = [
  { value: "general", fa: "عمومی", en: "General" },
  { value: "order", fa: "سفارش و فروشگاه", en: "Order & Shop" },
  { value: "recipe", fa: "دستورپخت و محتوا", en: "Recipes & Content" },
  { value: "partnership", fa: "همکاری", en: "Partnership" },
  { value: "support", fa: "پشتیبانی", en: "Support" },
];

type Errors = { name?: string; email?: string; message?: string };

export function ContactScreen() {
  const { getProductBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.contact as Record<string, string>;
  const router = useRouter();
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState<TopicValue>("general");
  const [topicDirty, setTopicDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  function copyEmail() {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(EMAIL_TO)
        .then(() => {
          setCopiedEmail(true);
          window.setTimeout(() => setCopiedEmail(false), 2500);
        })
        .catch(() => {});
    }
  }

  /* ---- order prefill (?product=slug from /shop/:slug CTA) ----
     Derived during RENDER (no effect-setState): the chip is a pure
     function of the ?product= param against the content snapshot. */
  const productParam = searchParams.get("product");
  const orderProduct = useMemo(() => {
    if (!productParam) return undefined;
    const p = getProductBySlug(productParam);
    return p && p.published ? p : undefined;
  }, [productParam, getProductBySlug]);
  /** typed text is never clobbered by a late prefill (render-readable) */
  const [messageDirty, setMessageDirty] = useState(false);

  /* render-time adjustment (AuthScreen precedent) — prefill the message
     once per product, only when the user hasn't typed anything yet */
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (orderProduct && prefilledFor !== orderProduct.slug) {
    setPrefilledFor(orderProduct.slug);
    if (!topicDirty) {
      setTopic("order");
    }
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
    if (!topicDirty) setTopic("general");
    router.replace("/contact", { scroll: false });
  }

  const Arrow = isFa ? ArrowLeft : ArrowRight;

  function validate(): Errors {
    const next: Errors = {};
    if (!name.trim()) next.name = t(ui, "form_err_name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t(ui, "form_err_email");
    if (message.trim().length < 10) next.message = t(ui, "form_err_message");
    else if (message.trim().length > MESSAGE_MAX) next.message = t(ui, "form_err_message_long");
    return next;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitted(false);
    setSubmitError(null);

    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          topic,
          message: message.trim(),
        }),
      });
      if (res.ok) {
        setSubmitted(true);
        setName("");
        setEmail("");
        setPhone("");
        setTopic("general");
        setTopicDirty(false);
        setMessage("");
        setMessageDirty(false);
        setErrors({});
        return;
      }

      const data = (await res.json().catch(() => null)) as
        | { error?: string; message_fa?: string; message_en?: string }
        | null;
      if (res.status === 429) {
        setSubmitError(
          (isFa ? data?.message_fa : data?.message_en) ?? t(ui, "form_err_rate_limit"),
        );
      } else {
        setSubmitError(
          (isFa ? data?.message_fa : data?.message_en) ?? t(ui, "form_err_submit"),
        );
      }
    } catch {
      setSubmitError(t(ui, "form_err_submit"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
      />

      {/* ---------------- ping form + meta panel ---------------- */}
      <PageSection
        tone="cream"
        ariaLabel={t(ui, "form_title")}
        containerClassName="grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px]"
      >
        <div className="min-w-0">
          <SectionHeader kicker={ui.form_kicker} title={t(ui, "form_title")} className="mb-5" />

          {/* order chip — the ?product= prefill source, always clearable */}
          {orderProduct && (
            <Surface
              role="status"
              variant="raised-sm"
              className="mt-4 flex max-w-2xl flex-wrap items-center gap-2 bg-mustard/25 px-3 py-2"
            >
              <Package className="h-4 w-4 shrink-0 text-crust" aria-hidden />
              <span
                className={cn(
                  "text-crust",
                  isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-widest",
                )}
              >
                {t(ui, "order_chip")}:
              </span>
              <span className="font-display text-sm font-bold">
                {isFa ? orderProduct.name_fa : orderProduct.name_en}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={clearOrder}
                aria-label={t(ui, "order_clear")}
                className="ms-auto"
              >
                <X className="h-3 w-3" aria-hidden />
                {t(ui, "order_clear")}
              </Button>
            </Surface>
          )}

          <form onSubmit={onSubmit} noValidate className="mt-6 max-w-2xl space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label
                  htmlFor="ping-name"
                  className={isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest"}
                >
                  {t(ui, "form_name")}
                </Label>
                <Input
                  id="ping-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t(ui, "form_name_ph")}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "ping-name-err" : undefined}
                />
                {errors.name && (
                  <p
                    id="ping-name-err"
                    className={
                      isFa
                        ? "font-body text-xs font-semibold text-brand-deep"
                        : "font-mono text-[11px] font-bold text-brand-deep"
                    }
                  >
                    {errors.name}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label
                  htmlFor="ping-email"
                  className={isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest"}
                >
                  {t(ui, "form_email")}
                </Label>
                <Input
                  id="ping-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t(ui, "form_email_ph")}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "ping-email-err" : undefined}
                  className="text-start font-mono text-sm"
                />
                {errors.email && (
                  <p
                    id="ping-email-err"
                    className={
                      isFa
                        ? "font-body text-xs font-semibold text-brand-deep"
                        : "font-mono text-[11px] font-bold text-brand-deep"
                    }
                  >
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label
                  htmlFor="ping-phone"
                  className={isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest"}
                >
                  {t(ui, "form_phone")}
                </Label>
                <Input
                  id="ping-phone"
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.slice(0, 32))}
                  placeholder={t(ui, "form_phone_ph")}
                  disabled={submitting}
                  className="text-start font-mono text-sm"
                />
              </div>

              <div className="space-y-2">
                <Label
                  asChild
                  className={isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest"}
                >
                  <span>{t(ui, "form_topic")}</span>
                </Label>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t(ui, "form_topic")}>
                  {TOPIC_OPTIONS.map((opt) => {
                    const selected = topic === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={submitting}
                        onClick={() => {
                          setTopic(opt.value);
                          setTopicDirty(true);
                        }}
                        className={cn(
                          "rounded-base border-2 px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                          selected
                            ? "border-border bg-ink text-cream shadow-hard-xs"
                            : "border-border/40 bg-surface text-ink hover:border-border",
                        )}
                      >
                        {isFa ? opt.fa : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <Label
                  htmlFor="ping-message"
                  className={isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest"}
                >
                  {t(ui, "form_message")}
                </Label>
                <span
                  dir="ltr"
                  className={cn(
                    "font-mono text-[10px] tracking-widest",
                    message.length > MESSAGE_MAX ? "font-bold text-brand-deep" : "text-ink-soft",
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
                disabled={submitting}
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? "ping-message-err" : undefined}
                className="text-sm"
              />
              {errors.message && (
                <p
                  id="ping-message-err"
                  className={
                    isFa
                      ? "font-body text-xs font-semibold text-brand-deep"
                      : "font-mono text-[11px] font-bold text-brand-deep"
                  }
                >
                  {errors.message}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {submitting ? t(ui, "form_sending") : t(ui, "form_send")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => {
                  setName("");
                  setEmail("");
                  setPhone("");
                  setTopic("general");
                  setTopicDirty(false);
                  setMessage("");
                  setErrors({});
                  setMessageDirty(false);
                  setSubmitted(false);
                  setSubmitError(null);
                }}
              >
                {t(ui, "form_reset")}
              </Button>
            </div>

            {submitError && (
              <Alert variant="destructive" role="alert" aria-live="assertive">
                <AlertDescription className="font-semibold">{submitError}</AlertDescription>
              </Alert>
            )}

            {submitted && (
              <Alert variant="success" role="status" aria-live="polite">
                <AlertDescription className="font-semibold">{t(ui, "form_ok")}</AlertDescription>
              </Alert>
            )}
          </form>
        </div>

        <aside aria-hidden className="no-print hidden items-start justify-center pt-12 lg:flex">
          <Card className="items-center justify-center border-s-4 border-s-mustard bg-surface p-8 text-ink shadow-hard-lg">
            <PixelCrumb size={96} />
          </Card>
        </aside>
      </PageSection>

      {/* ---------------- secondary direct email channel ---------------- */}
      <PageSection tone="surface" border="none" ariaLabel={t(ui, "channels_title")}>
        <SectionHeader kicker={ui.channels_kicker} title={t(ui, "channels_title")} />

        <div className="max-w-xl">
          <Surface variant="raised" className="p-5">
            <a
              href={`mailto:${EMAIL_TO}?subject=${encodeURIComponent("PING // BYTE")}`}
              aria-label={t(ui, "email_aria")}
              className="group flex flex-col focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span
                aria-hidden
                className="inline-flex size-10 items-center justify-center rounded-base border-2 border-border bg-brand-deep text-surface"
              >
                <Mail className="h-5 w-5" />
              </span>
              <span
                className={cn(
                  "mt-4 text-ink-soft",
                  isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-[0.25em]",
                )}
              >
                {t(ui, "email_label")}
              </span>
              <span dir="ltr" className="mt-1 text-start font-mono text-sm font-bold text-ink group-hover:text-brand-deep">
                {EMAIL_TO}
              </span>
              <span className="mt-2 text-xs leading-5 text-ink-soft">{t(ui, "email_desc")}</span>
            </a>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyEmail}
                aria-label={isFa ? "کپی آدرس ایمیل بایت" : "Copy BYTE email address"}
                className="min-h-10 gap-1.5 font-body text-xs font-semibold"
              >
                {copiedEmail ? (
                  <Check className="h-3.5 w-3.5 text-leaf-deep" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                )}
                <span>{copiedEmail ? (isFa ? "کپی شد" : "Copied") : isFa ? "کپی ایمیل" : "Copy email"}</span>
              </Button>
              <a
                href={`mailto:${EMAIL_TO}?subject=${encodeURIComponent("PING // BYTE")}`}
                className="inline-flex min-h-10 items-center gap-1.5 font-body text-xs font-bold text-brand-deep hover:underline"
              >
                <span>{isFa ? "باز کردن برنامهٔ ایمیل" : "Open email app"}</span>
                <Arrow className="size-3.5" aria-hidden />
              </a>
            </div>
          </Surface>
        </div>
      </PageSection>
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
