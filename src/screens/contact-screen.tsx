"use client";

/**
 * /contact — PING.BYTE (R2: real server route — metadata lives in the page;
 * this screen stays the client half: form state and validation).
 * The email form creates a mailto draft; it does not claim BYTE received it.
 * R5a item 2: ?product=slug (from the pantry detail CTA) prefills the
 * message with an honest order intent — the chip is clearable and the
 * prefill never clobbers typed text.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Mail, Package, X } from "lucide-react";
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

type Errors = { name?: string; email?: string; message?: string };

export function ContactScreen() {
  const { getProductBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.contact as Record<string, string>;
  const router = useRouter();
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [draftPrepared, setDraftPrepared] = useState(false);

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
    else if (message.trim().length > MESSAGE_MAX) next.message = t(ui, "form_err_message_long");
    return next;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const subject = encodeURIComponent("PING // BYTE");
    const body = encodeURIComponent(`${name.trim()} <${email.trim()}>\n\n${message.trim()}`);
    window.location.href = `mailto:${EMAIL_TO}?subject=${subject}&body=${body}`;
    setDraftPrepared(true);
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
      />

      {/* ---------------- channels ---------------- */}
      <PageSection tone="surface" ariaLabel={t(ui, "channels_title")}>
        <SectionHeader kicker={ui.channels_kicker} title={t(ui, "channels_title")} />

        <div className="max-w-xl">
          <a
            href={`mailto:${EMAIL_TO}?subject=${encodeURIComponent("PING // BYTE")}`}
            aria-label={t(ui, "email_aria")}
            className="hover-lift group flex flex-col rounded-base border-2 border-border bg-secondary-background p-5 shadow-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span
              aria-hidden
              className="inline-flex size-10 items-center justify-center rounded-base border-2 border-border bg-brand-deep text-surface"
            >
              <Mail className="h-5 w-5" />
            </span>
            <span className="mt-4 font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "email_label")}
            </span>
            <span dir="ltr" className="mt-1 text-start font-mono text-sm font-bold">
              {EMAIL_TO}
            </span>
            <span className="mt-2 text-xs leading-5 text-ink-soft">{t(ui, "email_desc")}</span>
            <Arrow
              aria-hidden
              className="mt-auto size-4 self-end text-brand-deep transition-transform duration-150 group-hover:scale-125"
            />
          </a>
        </div>
      </PageSection>

      {/* ---------------- ping form + meta panel ---------------- */}
      <PageSection
        tone="cream"
        border="none"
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
              <span className="font-mono text-[10px] uppercase tracking-widest text-crust">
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
                />
                {errors.name && (
                  <p id="ping-name-err" className="font-mono text-[11px] font-bold text-brand-deep">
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
                  className="text-start font-mono text-sm"
                />
                {errors.email && (
                  <p id="ping-email-err" className="font-mono text-[11px] font-bold text-brand-deep">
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
                aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? "ping-message-err" : undefined}
                className="text-sm"
              />
              {errors.message && (
                <p id="ping-message-err" className="font-mono text-[11px] font-bold text-brand-deep">
                  {errors.message}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit">
                {t(ui, "form_send")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setName("");
                  setEmail("");
                  setMessage("");
                  setErrors({});
                  setMessageDirty(false);
                  setDraftPrepared(false);
                }}
              >
                {t(ui, "form_reset")}
              </Button>
            </div>

            <Alert className="border-dashed bg-secondary-background shadow-none">
              <AlertDescription className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {t(ui, "form_demo_note")}
              </AlertDescription>
            </Alert>
            {draftPrepared && (
              <Alert variant="success" role="status" aria-live="polite">
                <AlertDescription className="font-semibold">
                  {t(ui, "form_ok")}
                </AlertDescription>
              </Alert>
            )}
          </form>
        </div>

        <aside aria-hidden className="no-print hidden items-start justify-center pt-12 lg:flex">
          <Card className="items-center justify-center bg-ink p-8 text-cream shadow-hard-lg">
            <PixelCrumb size={96} />
          </Card>
        </aside>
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
