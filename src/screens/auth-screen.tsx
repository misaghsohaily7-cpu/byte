"use client";

/**
 * /login + /register — BYTE.ID.SYS (CHANGE 5 / C5-1; R2: real server routes —
 * per-mode metadata lives in each page, the client form hydrates inside).
 * One terminal-window card, two modes (login | register).
 * - Credentials auth via next-auth signIn({ redirect:false }) — SPA stays alive.
 * - Register → POST /api/auth/register → verify email before sign-in.
 * - Decision C: the Google button renders ONLY when the deployment
 *   sets NEXT_PUBLIC_GOOGLE_ENABLED=true (honest UI, no dead buttons).
 */

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { BookOpen, Eye, EyeOff, Handshake, Heart, House, KeyRound, LockKeyhole, Loader2, Smartphone } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useSession } from "next-auth/react";
import { UI } from "@/data/client";
import { isValidNewPassword } from "@/lib/password-policy";
import { safeLocalPath } from "@/lib/safe-local-path";
import { toPersianDigits } from "@/lib/design/numbers";
import { normalizeIranMobile } from "@/lib/sms/phone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";

export type AuthMode = "login" | "register";
export type AuthScreenProps = {
  mode: AuthMode;
  googleEnabled?: boolean;
  smsEnabled?: boolean;
};

type FieldErrors = { name?: string; email?: string; identifier?: string; username?: string; password?: string };
type ServerCode = "invalid_input" | "email_taken" | "username_taken" | "credentials" | "rate_limited" | "email_unavailable" | "generic";

/**
 * Errors are stored as UI-STRING KEYS (never rendered strings) so they
 * re-translate live when the user flips FA↔EN, and are cleared when the
 * screen flips between login/register (same component instance — Routes
 * keeps AuthScreen mounted across both paths).
 */
const FIELD_ERR_KEYS = {
  name: "err_name",
  email: "err_email",
  identifier: "err_identifier",
  username: "err_username",
  password: "err_password",
} as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

/** Map a server/auth failure to the right bilingual error string key. */
function codeToKey(code: ServerCode): string {
  switch (code) {
    case "invalid_input":
      return "err_email";
    case "email_taken":
      return "err_email_taken";
    case "username_taken":
      return "err_username_taken";
    case "credentials":
      return "err_credentials";
    case "rate_limited":
      return "err_rate_limited";
    case "email_unavailable":
      return "err_email_unavailable";
    default:
      return "err_generic";
  }
}

/**
 * Suspense boundary — ?next= is read via useSearchParams (R5b Phase 4:
 * the /club funnel lands on /login?next=/club), which requires one for
 * static prerendering on both /login and /register shells.
 */
export function AuthScreen({
  mode,
  googleEnabled,
  smsEnabled,
}: AuthScreenProps) {
  return (
    <Suspense
      fallback={
        <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
          <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
            LOADING…
          </p>
        </div>
      }
    >
      <AuthScreenInner mode={mode} googleEnabled={googleEnabled} smsEnabled={smsEnabled} />
    </Suspense>
  );
}

function oauthErrorMessage(code: string | null, isFa: boolean): string | null {
  if (!code) return null;
  if (code === "AccessDenied" || code === "OAuthAccountNotLinked") {
    return isFa
      ? "این ایمیل قبلاً با رمز عبور ثبت شده یا حساب غیرفعال است. ابتدا با رمز عبور وارد شوید و از حساب کاربری (/me) اتصال گوگل را فعال کنید."
      : "This email already belongs to a password account or is inactive. Sign in with password first, then link Google from /me.";
  }
  if (code === "OAuthSignin" || code === "OAuthCallback" || code === "Callback") {
    return isFa
      ? "اتصال به گوگل تکمیل نشد. تنظیمات اتصال یا دسترسی اینترنت را بررسی کنید و دوباره تلاش کنید."
      : "Google sign-in did not complete. Please verify OAuth configuration and try again.";
  }
  return isFa ? "ورود انجام نشد؛ دوباره تلاش کنید." : "Authentication could not be completed. Please try again.";
}

function AuthScreenInner({
  mode,
  googleEnabled: googleEnabledProp,
  smsEnabled: smsEnabledProp,
}: AuthScreenProps) {
  const { t, isFa } = useLanguage();
  const c = UI.auth as Record<string, string>;
  const labelClass = isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest";
  const errorClass = isFa ? "font-body text-xs font-semibold text-brand" : "font-mono text-[11px] font-bold text-brand";
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  /* ?next= funnel target — same-origin paths only (open-redirect guard) */
  const rawNextParam = searchParams.get("next");
  const safeNext = safeLocalPath(rawNextParam);
  /* PHASE 3A-UX — ?mode=partner: partner login tab. Post-login routing is
     resolved SERVER-side by /auth/partner-redirect (live role + Partner row:
     staff → /admin, partner → /partner, applicant → /partner/apply). */
  const partnerMode = searchParams.get("mode") === "partner";
  const oauthErrParam = searchParams.get("error");
  const { toast } = useToast();

  const googleEnabled = googleEnabledProp ?? process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";
  const smsEnabled = smsEnabledProp ?? true;
  const allowSmsHere = !partnerMode && smsEnabled;

  const [authMethod, setAuthMethod] = useState<"sms" | "password">(allowSmsHere ? "sms" : "password");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formErrorKey, setFormErrorKey] = useState<ServerCode | null>(null);
  const [busy, setBusy] = useState(false);

  // SMS OTP flow state
  const [smsPhone, setSmsPhone] = useState("");
  const [smsName, setSmsName] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [smsStep, setSmsStep] = useState<"phone" | "otp">("phone");
  const [smsChallengeToken, setSmsChallengeToken] = useState("");
  const [smsMaskedPhone, setSmsMaskedPhone] = useState("");
  const [smsDevCode, setSmsDevCode] = useState<string | null>(null);
  const [smsResendLeft, setSmsResendLeft] = useState(0);
  const [smsError, setSmsError] = useState<string | null>(null);
  const [smsBusy, setSmsBusy] = useState(false);

  useEffect(() => {
    if (smsResendLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSmsResendLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [smsResendLeft]);

  // mode flip (login ↔ register) = new intent → wipe stale error state.
  // Render-time adjustment (NOT an effect) keeps typed fields and passes lint.
  const [prevMode, setPrevMode] = useState(mode);
  if (prevMode !== mode) {
    setPrevMode(mode);
    setErrors({});
    setFormErrorKey(null);
    setSmsError(null);
  }
  const [prevPartnerMode, setPrevPartnerMode] = useState(partnerMode);
  if (prevPartnerMode !== partnerMode) {
    setPrevPartnerMode(partnerMode);
    if (partnerMode) setAuthMethod("password");
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (mode === "register" && name.trim().length < 2) next.name = FIELD_ERR_KEYS.name;
    if (mode === "register" && !EMAIL_RE.test(email.trim())) next.email = FIELD_ERR_KEYS.email;
    if (mode === "register" && !USERNAME_RE.test(username.trim().toLowerCase())) next.username = FIELD_ERR_KEYS.username;
    if (mode === "login") {
      const value = identifier.trim().toLowerCase();
      if (!(value.includes("@") ? EMAIL_RE.test(value) : USERNAME_RE.test(value))) {
        next.identifier = FIELD_ERR_KEYS.identifier;
      }
    }
    if (mode === "register" && !isValidNewPassword(password)) next.password = FIELD_ERR_KEYS.password;
    if (mode === "login" && password.length === 0) next.password = FIELD_ERR_KEYS.password;
    return next;
  }

  function readReferralCode(): string | null {
    let refCode: string | null = searchParams.get("ref");
    if (!refCode && typeof sessionStorage !== "undefined") {
      try {
        refCode = sessionStorage.getItem("byte:ref");
      } catch {
        /* storage disabled */
      }
    }
    return refCode;
  }

  async function requestSmsCode(e?: React.FormEvent) {
    e?.preventDefault();
    setSmsError(null);
    const normalized = normalizeIranMobile(smsPhone);
    if (!normalized) {
      setSmsError(
        isFa
          ? "شماره موبایل معتبر وارد کنید (مثال: 09123456789)."
          : "Enter a valid mobile number (e.g. 09123456789).",
      );
      return;
    }

    setSmsBusy(true);
    try {
      const res = await fetch("/api/auth/sms/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalized }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        retryAfterSeconds?: number;
        challengeToken?: string;
        maskedPhone?: string;
        cooldownSeconds?: number;
        devCode?: string;
      } | null;

      if (!res.ok || !data?.challengeToken) {
        if (data?.error === "cooldown_active") {
          const secs = data.retryAfterSeconds ?? 60;
          setSmsResendLeft(secs);
          setSmsError(
            isFa
              ? `لطفاً ${toPersianDigits(String(secs))} ثانیه صبر کنید و دوباره درخواست دهید.`
              : `Please wait ${secs}s before requesting another code.`,
          );
        } else if (data?.error === "rate_limited") {
          setSmsError(
            isFa
              ? "تعداد درخواست پیامک زیاد بوده است؛ چند دقیقه دیگر تلاش کنید."
              : "Too many SMS requests. Try again in a few minutes.",
          );
        } else if (data?.error === "sms_provider_not_configured" || data?.error === "sms_disabled") {
          setSmsError(
            isFa
              ? "سرویس پیامک هنوز در تنظیمات سرور پیکربندی نشده است؛ از ورود با ایمیل یا گوگل استفاده کنید."
              : "SMS gateway is not configured on the server yet. Use email or Google sign-in.",
          );
        } else {
          setSmsError(isFa ? "ارسال پیامک انجام نشد؛ دوباره تلاش کنید." : "Could not send verification SMS.");
        }
        return;
      }

      setSmsChallengeToken(data.challengeToken);
      setSmsMaskedPhone(data.maskedPhone ?? normalized);
      setSmsDevCode(data.devCode ?? null);
      setSmsResendLeft(data.cooldownSeconds ?? 60);
      setSmsCode("");
      setSmsStep("otp");
      toast({
        description: isFa
          ? `کد تایید به ${data.maskedPhone ?? normalized} ارسال شد.`
          : `Verification code sent to ${data.maskedPhone ?? normalized}.`,
      });
    } catch {
      setSmsError(isFa ? "خطا در ارتباط با سرور پیامک." : "Network error sending verification code.");
    } finally {
      setSmsBusy(false);
    }
  }

  async function verifySmsCode(e: React.FormEvent) {
    e.preventDefault();
    setSmsError(null);
    const normalized = normalizeIranMobile(smsPhone);
    if (!normalized || !smsChallengeToken) {
      setSmsStep("phone");
      return;
    }
    if (smsCode.trim().length < 6) {
      setSmsError(isFa ? "کد تایید ۶ رقمی را کامل وارد کنید." : "Enter the 6-digit verification code.");
      return;
    }

    setSmsBusy(true);
    try {
      const refCode = readReferralCode();
      const result = await signIn("sms-otp", {
        redirect: false,
        phone: normalized,
        code: smsCode.trim(),
        challengeToken: smsChallengeToken,
        name: smsName.trim(),
        ref: refCode ?? "",
      });

      if (result?.error) {
        setSmsError(
          isFa
            ? "کد واردشده نادرست یا منقضی است (حساب‌های ادمین باید با رمز و تأیید دومرحله‌ای وارد شوند)."
            : "Code is invalid or expired.",
        );
        return;
      }

      toast({ description: `${t(c, "ok_welcome")} ${smsMaskedPhone || normalized}` });
      router.push(rawNextParam ? safeNext : "/auth/role-redirect");
    } catch {
      setSmsError(isFa ? "خطا در بررسی کد تایید." : "Verification failed.");
    } finally {
      setSmsBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormErrorKey(null);

    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      if (mode === "register") {
        /* I7 — carry the referral code from ?ref or sessionStorage (the
           /join landing page stores it so it survives navigation). */
        let refCode: string | null = searchParams.get("ref");
        if (!refCode && typeof sessionStorage !== "undefined") {
          try {
            refCode = sessionStorage.getItem("byte:ref");
          } catch {
            /* storage disabled */
          }
        }
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), username: username.trim(), name: name.trim(), password, ref: refCode ?? undefined }),
        });
        const data = (await res.json().catch(() => null)) as { error?: string; verificationUrl?: string } | null;
        if (!res.ok) {
          const code: ServerCode =
            data?.error === "email_taken"
              ? "email_taken"
              : data?.error === "username_taken"
                ? "username_taken"
              : data?.error === "invalid_input"
                ? "invalid_input"
              : data?.error === "rate_limited"
                ? "rate_limited"
              : data?.error === "email_unavailable"
                ? "email_unavailable"
                : "generic";
          setFormErrorKey(code);
          setBusy(false);
          return;
        }
        const verificationParams = new URLSearchParams({ email: email.trim().toLowerCase() });
        if (data?.verificationUrl) {
          const token = new URL(data.verificationUrl, window.location.origin).searchParams.get("token");
          if (token) verificationParams.set("token", token);
        }
        router.push(`/verify-email?${verificationParams.toString()}`);
        return;
      }

      const result = await signIn("credentials", {
        redirect: false,
        identifier: identifier.trim(),
        password,
      });

      if (result?.error) {
        setFormErrorKey("credentials");
        setBusy(false);
        return;
      }

      toast({
        description: `${t(c, "ok_welcome")} ${identifier.trim()}`,
      });
      const rawNext = searchParams.get("next");
      router.push(partnerMode ? "/auth/partner-redirect" : rawNext ? safeNext : "/auth/role-redirect");
    } catch {
      setFormErrorKey("generic");
      setBusy(false);
    }
  }

  /* ---------------- already signed in ---------------- */
  if (status === "authenticated") {
    const needsUsername = session?.user.usernameRequired === true;
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-5 px-4 py-20 text-center sm:px-6">
        <AuthWindowChrome title="BYTE ID" />
        <h1 className="font-display text-2xl font-bold sm:text-3xl">
          {t(c, needsUsername ? "username_required_title" : "account")}
        </h1>
        <p className="max-w-[46ch] leading-7 text-ink-soft">
          {t(c, needsUsername ? "username_required_sub" : "login_sub")}
        </p>
        <Button asChild className="text-xs">
          <Link href={needsUsername ? `/account/complete-username?next=${encodeURIComponent(safeNext)}` : "/"}>
            <span className="inline-flex items-center gap-2">
              <House className="h-4 w-4" aria-hidden />
              {t(c, needsUsername ? "username_required_cta" : "account_home_cta")}
            </span>
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-10 sm:px-6 md:py-16">
      <Card className="grid w-full max-w-5xl gap-0 overflow-hidden bg-cream p-0 shadow-hard-lg md:grid-cols-[minmax(17rem,0.85fr)_minmax(22rem,1.15fr)]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-panel-dark p-7 text-panel-text md:flex lg:p-9">
          <div aria-hidden className="absolute inset-y-0 end-0 w-2 bg-brand" />
          <div>
            <div className="flex items-center gap-3">
              <span className="rounded-base border-2 border-panel-text/25 bg-panel-text p-1.5"><PixelCrumb size={48} /></span>
              <ByteWordmark className="font-display text-2xl font-bold tracking-tight text-panel-text" />
            </div>
            <p className="mt-8 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-mustard">{t(c, "kicker")}</p>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight lg:text-4xl">{t(c, "panel_title")}</h2>
            <p className="mt-4 max-w-[38ch] text-sm leading-7 text-panel-muted">{t(c, "panel_sub")}</p>
          </div>
          <ul className="mt-10 space-y-3 border-t border-panel-text/20 pt-5 text-sm text-panel-text">
            <li className="flex items-center gap-3"><Heart className="h-4 w-4 text-brand" aria-hidden /><span>{t(c, "panel_saved")}</span></li>
            <li className="flex items-center gap-3"><BookOpen className="h-4 w-4 text-mustard" aria-hidden /><span>{t(c, "panel_sync")}</span></li>
            <li className="flex items-center gap-3"><LockKeyhole className="h-4 w-4 text-leaf" aria-hidden /><span>{t(c, "panel_private")}</span></li>
          </ul>
          <div className="mt-8 flex justify-end opacity-75">
            <VerticalPixelMark size="large" />
          </div>
        </aside>
        <div className="mx-auto w-full max-w-md">
        {/* terminal window */}
        <section aria-label={mode === "login" ? t(c, "login_title") : t(c, "register_title")}>
          <div className="rounded-base border-2 border-border bg-cream md:border-0 md:shadow-none">
            <AuthWindowChrome title="BYTE ID" />

            <div className="p-5 sm:p-7">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
                {t(c, "kicker")}
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                {mode === "login" ? t(c, "login_title") : t(c, "register_title")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-ink-soft">
                {mode === "login" ? t(c, "login_sub") : t(c, "register_sub")}
              </p>

              {oauthErrorMessage(oauthErrParam, isFa) && (
                <Alert variant="destructive" role="alert" className="mt-4">
                  <AlertDescription className={errorClass}>
                    {oauthErrorMessage(oauthErrParam, isFa)}
                  </AlertDescription>
                </Alert>
              )}

              {allowSmsHere && (
                <div
                  role="tablist"
                  aria-label={isFa ? "روش احراز هویت" : "Sign-in method"}
                  className="mt-5 grid grid-cols-2 gap-1.5 rounded-base border-2 border-border bg-surface-dim p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMethod === "sms"}
                    onClick={() => { setAuthMethod("sms"); setFormErrorKey(null); }}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-base px-2 font-body text-xs font-bold transition-colors",
                      authMethod === "sms"
                        ? "bg-mustard text-ink-on-accent shadow-hard-xs"
                        : "text-ink-soft hover:text-ink",
                    )}
                  >
                    <Smartphone className="size-3.5 shrink-0" aria-hidden />
                    <span>{isFa ? "پیامک (کد تایید)" : "SMS OTP"}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMethod === "password"}
                    onClick={() => { setAuthMethod("password"); setSmsError(null); }}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-base px-2 font-body text-xs font-bold transition-colors",
                      authMethod === "password"
                        ? "bg-mustard text-ink-on-accent shadow-hard-xs"
                        : "text-ink-soft hover:text-ink",
                    )}
                  >
                    <KeyRound className="size-3.5 shrink-0" aria-hidden />
                    <span>{isFa ? "نام کاربری / ایمیل" : "Email / Password"}</span>
                  </button>
                </div>
              )}

              {allowSmsHere && authMethod === "sms" ? (
                <form onSubmit={smsStep === "phone" ? requestSmsCode : verifySmsCode} className="mt-5 space-y-4">
                  {smsStep === "phone" ? (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="sms-phone" className={labelClass}>
                          {isFa ? "شماره موبایل" : "Mobile phone"}
                        </Label>
                        <Input
                          id="sms-phone"
                          type="tel"
                          inputMode="tel"
                          dir="ltr"
                          value={smsPhone}
                          onChange={(e) => setSmsPhone(e.target.value)}
                          placeholder="09123456789"
                          autoComplete="tel"
                          className="text-start font-mono text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="sms-name" className={labelClass}>
                          {isFa ? "نام نمایشی (برای ثبت‌نام جدید — اختیاری)" : "Display name (optional for new users)"}
                        </Label>
                        <Input
                          id="sms-name"
                          type="text"
                          value={smsName}
                          onChange={(e) => setSmsName(e.target.value)}
                          placeholder={isFa ? "مثلاً سارا یا سرآشپز بایت" : "e.g. Sara"}
                          maxLength={40}
                          className="font-body text-sm"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-border/40 bg-surface px-3 py-2 text-xs">
                        <span className="text-ink-soft">
                          {isFa ? "کد ۶ رقمی ارسال شد به:" : "6-digit code sent to:"}{" "}
                          <strong dir="ltr" className="font-mono text-ink">{smsMaskedPhone}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => { setSmsStep("phone"); setSmsError(null); }}
                          className="cursor-pointer font-body text-xs font-bold text-brand-deep underline"
                        >
                          {isFa ? "تغییر شماره" : "Edit"}
                        </button>
                      </div>

                      {smsDevCode && (
                        <div className="rounded-base border-2 border-mustard bg-mustard/20 px-3 py-2 text-xs text-ink">
                          <span className="font-body font-semibold">
                            {isFa ? "کد تست لوکال (پیش‌نمایش بدون پنل پیامک): " : "Local test code: "}
                          </span>
                          <code dir="ltr" className="font-mono text-sm font-bold tracking-widest">
                            {smsDevCode}
                          </code>
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label htmlFor="sms-code" className={labelClass}>
                          {isFa ? "کد تایید ۶ رقمی" : "6-digit code"}
                        </Label>
                        <Input
                          id="sms-code"
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={6}
                          value={smsCode}
                          onChange={(e) => setSmsCode(e.target.value)}
                          placeholder="123456"
                          autoComplete="one-time-code"
                          className="text-center font-mono text-lg font-bold tracking-[0.4em]"
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-ink-soft">
                        {smsResendLeft > 0 ? (
                          <span>
                            {isFa
                              ? `ارسال مجدد تا ${toPersianDigits(String(smsResendLeft))} ثانیه دیگر`
                              : `Resend in ${smsResendLeft}s`}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={smsBusy}
                            onClick={() => void requestSmsCode()}
                            className="cursor-pointer font-body font-bold text-brand-deep underline"
                          >
                            {isFa ? "ارسال مجدد کد تایید" : "Resend code"}
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {smsError && (
                    <Alert variant="destructive" role="alert">
                      <AlertDescription className={errorClass}>{smsError}</AlertDescription>
                    </Alert>
                  )}

                  <Button type="submit" disabled={smsBusy} className="w-full text-xs font-bold">
                    {smsBusy ? (
                      <span className="inline-flex items-center gap-2">
                        {t(c, "working")}
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      </span>
                    ) : smsStep === "phone" ? (
                      <span>{isFa ? "ارسال کد تایید پیامکی" : "Send SMS verification code"}</span>
                    ) : (
                      <span>{isFa ? "تایید کد و ورود به بایت" : "Verify & Sign in"}</span>
                    )}
                  </Button>

                  {googleEnabled && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={smsBusy}
                      onClick={() => void signIn("google", { callbackUrl: rawNextParam ? safeNext : "/auth/role-redirect" })}
                      className="w-full gap-2 text-xs font-bold"
                    >
                      <GoogleMark />
                      <span>{isFa ? "ورود یا ثبت‌نام سریع با گوگل" : t(c, "google")}</span>
                    </Button>
                  )}
                </form>
              ) : (
              <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
                {/* display name — register only */}
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="auth-name" className={labelClass}>
                      {t(c, "name")}
                    </Label>
                    <Input
                      id="auth-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t(c, "name_ph")}
                      autoComplete="nickname"
                      maxLength={40}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "auth-name-err" : undefined}
                      className="font-body text-sm"
                    />
                    {errors.name && (
                      <p id="auth-name-err" className={errorClass}>
                        {t(c, errors.name)}
                      </p>
                    )}
                  </div>
                )}

                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="auth-username" className={labelClass}>
                      {t(c, "username")}
                    </Label>
                    <Input
                      id="auth-username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      placeholder={t(c, "username_ph")}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      dir="ltr"
                      minLength={3}
                      maxLength={30}
                      aria-invalid={Boolean(errors.username)}
                      aria-describedby={errors.username ? "auth-username-err" : "auth-username-help"}
                      className="font-mono text-sm"
                    />
                    <p id="auth-username-help" className={cn("text-ink-soft", isFa ? "font-body text-xs" : "font-mono text-[10px]")}>{t(c, "username_help")}</p>
                    {errors.username && <p id="auth-username-err" className={errorClass}>{t(c, errors.username)}</p>}
                  </div>
                )}

                {mode === "register" ? (
                  <div className="space-y-2">
                    <Label htmlFor="auth-email" className={labelClass}>{t(c, "email")}</Label>
                    <Input id="auth-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t(c, "email_ph")} autoComplete="email"
                      aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "auth-email-err" : undefined}
                      className="text-start font-mono text-sm" />
                    {errors.email && <p id="auth-email-err" className={errorClass}>{t(c, errors.email)}</p>}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="auth-identifier" className={labelClass}>{t(c, "identifier")}</Label>
                    <Input id="auth-identifier" type="text" dir="ltr" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={t(c, "identifier_ph")}
                      autoComplete="username" autoCapitalize="none" spellCheck={false}
                      aria-invalid={Boolean(errors.identifier)} aria-describedby={errors.identifier ? "auth-identifier-err" : undefined}
                      className="text-start font-mono text-sm" />
                    {errors.identifier && <p id="auth-identifier-err" className={errorClass}>{t(c, errors.identifier)}</p>}
                  </div>
                )}

                {/* password */}
                <div className="space-y-2">
                  <Label htmlFor="auth-password" className={labelClass}>
                    {t(c, "password")}
                  </Label>
                  <div className="relative">
                    <Input
                      id="auth-password"
                      type={showPw ? "text" : "password"}
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "register" ? t(c, "password_ph") : undefined}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? "auth-password-err" : undefined}
                      className="min-h-11 pe-12 text-start font-mono text-sm"
                    />
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setShowPw((v) => !v)}
                      aria-pressed={showPw}
                      aria-label={showPw ? t(c, "hide_pw") : t(c, "show_pw")}
                      title={showPw ? t(c, "hide_pw") : t(c, "show_pw")}
                      className="absolute inset-y-0 end-1 my-auto size-10 border-0 p-0 text-ink-soft no-underline hover:text-ink hover:no-underline"
                    >
                      {showPw ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </Button>
                  </div>
                  {errors.password && (
                    <p id="auth-password-err" className={errorClass}>
                      {t(c, errors.password)}
                    </p>
                  )}
                  {/* self-service reset — R5a item 1 follow-up: without this
                      link the reset flow is unreachable by real users */}
                  {mode === "login" && (
                    <Link
                      href="/forgot-password"
                      className={cn(
                        "inline-flex min-h-12 items-center text-ink-soft underline decoration-dotted underline-offset-4 transition-colors hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                        isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-widest",
                      )}
                    >
                      {t(c, "forgot_link")}
                    </Link>
                  )}
                </div>

                {/* form-level error (stored as key → always current language) */}
                {formErrorKey && (
                  <Alert variant="destructive" role="alert">
                    <AlertDescription className={errorClass}>
                      {t(c, codeToKey(formErrorKey))}
                    </AlertDescription>
                  </Alert>
                )}

                {/* submit */}
                <Button type="submit" disabled={busy} className="w-full text-xs">
                  {busy ? (
                    <span className="inline-flex items-center gap-2">
                      {t(c, "working")}
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      {mode === "login" ? t(c, "login_btn") : t(c, "register_btn")}
                    </span>
                  )}
                </Button>

                {/* Google — honest, rendered when server OAuth creds or public opt-in are set */}
                {googleEnabled && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void signIn("google", { callbackUrl: rawNextParam ? safeNext : "/auth/role-redirect" })}
                    className="w-full gap-2 text-xs font-bold"
                  >
                    <GoogleMark />
                    <span>{isFa ? "ورود یا ثبت‌نام سریع با گوگل" : t(c, "google")}</span>
                  </Button>
                )}
              </form>
              )}

              {/* mode switch */}
              <p className="mt-6 border-t-2 border-dashed border-line pt-4 text-center font-mono text-xs text-ink-soft">
                {mode === "login" ? t(c, "to_register_q") : t(c, "to_login_q")}{" "}
                <Link
                  href={mode === "login" ? "/register" : "/login"}
                  className={cn(
                    "font-bold text-brand-deep underline decoration-2 underline-offset-4",
                    "hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                  )}
                >
                  {mode === "login" ? t(c, "to_register") : t(c, "to_login")}
                </Link>
              </p>

              {/* PHASE 3A-UX — partner login option (same form, partner funnel) */}
              {mode === "login" && !partnerMode && (
                <p className="mt-3 text-center font-mono text-xs text-ink-soft">
                  <Link
                    href="/login?mode=partner"
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 font-bold text-ink underline decoration-2 decoration-mustard underline-offset-4",
                      "hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    )}
                  >
                    <Handshake className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? "ورود همکاران" : "Partner Login"}
                  </Link>
                </p>
              )}
              {mode === "login" && partnerMode && (
                <>
                  <Alert role="note" className="mt-4 bg-mustard/20 text-center shadow-hard-sm">
                    <AlertDescription className="w-full text-center font-body text-xs font-semibold text-ink">
                      <Handshake className="me-1 inline h-3.5 w-3.5" aria-hidden />
                      {isFa
                        ? "ورود همکار · حساب‌های همکار تجاری و ادیتور مستقیماً توسط مدیر اصلی بایت ساخته می‌شوند."
                        : "Partner & Editor mode — accounts are provisioned directly by BYTE Admin."}
                    </AlertDescription>
                  </Alert>
                  <p className="mt-3 text-center font-mono text-xs text-ink-soft">
                    <Link
                      href="/login"
                      className={cn(
                        "inline-flex min-h-9 items-center font-bold text-ink underline decoration-2 decoration-line underline-offset-4",
                        "hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      )}
                    >
                      {isFa ? "ورود عادی" : "Standard login"}
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>

        </section>
        </div>
      </Card>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.87z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.07.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.3 0 3.24 2.7 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

/** Shared ink title bar with window chrome dots + module id + status chip. */
function AuthWindowChrome({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-panel-dark px-3 py-2">
      <VerticalPixelMark />
      <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-panel-text">
        {title}
      </span>
      <Badge variant="outline" size="xs" dir="ltr" className="border-panel-text/40 bg-transparent font-pixel text-[9px] leading-normal text-mustard">
        SECURE
      </Badge>
    </div>
  );
}
