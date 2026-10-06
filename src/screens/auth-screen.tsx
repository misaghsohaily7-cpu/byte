"use client";

/**
 * /login + /register — BYTE.ID.SYS (CHANGE 5 / C5-1; R2: real server routes —
 * per-mode metadata lives in each page, the client form hydrates inside).
 * One terminal-window card, two modes (login | register).
 * - Credentials auth via next-auth signIn({ redirect:false }) — SPA stays alive.
 * - Register → POST /api/auth/register → auto sign-in → home.
 * - Decision C: the Google button renders ONLY when the deployment
 *   sets NEXT_PUBLIC_GOOGLE_ENABLED=true (honest UI, no dead buttons).
 */

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, Handshake, House, Loader2 } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useSession } from "next-auth/react";
import { UI } from "@/data/client";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export type AuthMode = "login" | "register";

type FieldErrors = { name?: string; email?: string; password?: string };
type ServerCode = "invalid_input" | "email_taken" | "credentials" | "generic";

/**
 * Errors are stored as UI-STRING KEYS (never rendered strings) so they
 * re-translate live when the user flips FA↔EN, and are cleared when the
 * screen flips between login/register (same component instance — Routes
 * keeps AuthScreen mounted across both paths).
 */
const FIELD_ERR_KEYS = {
  name: "err_name",
  email: "err_email",
  password: "err_password",
} as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Map a server/auth failure to the right bilingual error string key. */
function codeToKey(code: ServerCode): string {
  switch (code) {
    case "invalid_input":
      return "err_email";
    case "email_taken":
      return "err_email_taken";
    case "credentials":
      return "err_credentials";
    default:
      return "err_generic";
  }
}

/**
 * Suspense boundary — ?next= is read via useSearchParams (R5b Phase 4:
 * the /club funnel lands on /login?next=/club), which requires one for
 * static prerendering on both /login and /register shells.
 */
export function AuthScreen({ mode }: { mode: AuthMode }) {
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
      <AuthScreenInner mode={mode} />
    </Suspense>
  );
}

function AuthScreenInner({ mode }: { mode: AuthMode }) {
  const { t } = useLanguage();
  const c = UI.auth as Record<string, string>;
  const { status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  /* ?next= funnel target — same-origin paths only (open-redirect guard) */
  const nextParam = searchParams.get("next") ?? "/";
  const safeNext = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  /* PHASE 3A-UX — ?mode=partner: partner login tab. Post-login routing is
     resolved SERVER-side by /auth/partner-redirect (live role + Partner row:
     staff → /admin, partner → /partner, applicant → /partner/apply). */
  const partnerMode = searchParams.get("mode") === "partner";
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formErrorKey, setFormErrorKey] = useState<ServerCode | null>(null);
  const [busy, setBusy] = useState(false);

  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";

  // mode flip (login ↔ register) = new intent → wipe stale error state.
  // Render-time adjustment (NOT an effect) keeps typed fields and passes lint.
  const [prevMode, setPrevMode] = useState(mode);
  if (prevMode !== mode) {
    setPrevMode(mode);
    setErrors({});
    setFormErrorKey(null);
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (mode === "register" && name.trim().length < 2) next.name = FIELD_ERR_KEYS.name;
    if (!EMAIL_RE.test(email.trim())) next.email = FIELD_ERR_KEYS.email;
    if (password.length < 8) next.password = FIELD_ERR_KEYS.password;
    return next;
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
          body: JSON.stringify({ email: email.trim(), name: name.trim(), password, ref: refCode ?? undefined }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { error?: string } | null;
          const code: ServerCode =
            data?.error === "email_taken"
              ? "email_taken"
              : data?.error === "invalid_input"
                ? "invalid_input"
                : "generic";
          setFormErrorKey(code);
          setBusy(false);
          return;
        }
      }

      const result = await signIn("credentials", {
        redirect: false,
        email: email.trim(),
        password,
      });

      if (result?.error) {
        setFormErrorKey("credentials");
        setBusy(false);
        return;
      }

      toast({
        description: `${t(c, mode === "register" ? "ok_registered" : "ok_welcome")} ${
          name.trim() || email.trim().split("@")[0]
        }`,
      });
      router.push(partnerMode ? "/auth/partner-redirect" : safeNext);
    } catch {
      setFormErrorKey("generic");
      setBusy(false);
    }
  }

  /* ---------------- already signed in ---------------- */
  if (status === "authenticated") {
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-5 px-4 py-20 text-center sm:px-6">
        <AuthWindowChrome title="BYTE.ID.SYS" />
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{t(c, "account")}</h1>
        <p className="max-w-[46ch] leading-7 text-ink-soft">{t(c, "login_sub")}</p>
        <RetroButton asChild tone="primary" className="font-mono text-xs">
          <Link href="/">
            <span className="inline-flex items-center gap-2">
              <House className="h-4 w-4" aria-hidden />
              BYTE
            </span>
          </Link>
        </RetroButton>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-14 sm:px-6 md:py-20">
      <div className="w-full max-w-md">
        {/* terminal window */}
        <section aria-label={mode === "login" ? t(c, "login_title") : t(c, "register_title")}>
          <div className="border-2 border-ink bg-cream shadow-hard-lg">
            <AuthWindowChrome title="BYTE.ID.SYS" />

            <div className="p-5 sm:p-7">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
                {c.kicker}
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                {mode === "login" ? t(c, "login_title") : t(c, "register_title")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-ink-soft">
                {mode === "login" ? t(c, "login_sub") : t(c, "register_sub")}
              </p>

              <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
                {/* display name — register only */}
                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="auth-name" className="font-mono text-[11px] uppercase tracking-widest">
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
                      className="rounded-none border-2 border-ink bg-surface font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                    />
                    {errors.name && (
                      <p id="auth-name-err" className="font-mono text-[11px] font-bold text-brand">
                        {t(c, errors.name)}
                      </p>
                    )}
                  </div>
                )}

                {/* email */}
                <div className="space-y-2">
                  <Label htmlFor="auth-email" className="font-mono text-[11px] uppercase tracking-widest">
                    {t(c, "email")}
                  </Label>
                  <Input
                    id="auth-email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t(c, "email_ph")}
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "auth-email-err" : undefined}
                    className="rounded-none border-2 border-ink bg-surface text-start font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                  />
                  {errors.email && (
                    <p id="auth-email-err" className="font-mono text-[11px] font-bold text-brand">
                      {t(c, errors.email)}
                    </p>
                  )}
                </div>

                {/* password */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="auth-password" className="font-mono text-[11px] uppercase tracking-widest">
                      {t(c, "password")}
                    </Label>
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-pressed={showPw}
                      aria-label={showPw ? t(c, "hide_pw") : t(c, "show_pw")}
                      className="inline-flex min-h-12 items-center gap-1 px-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft hover:text-brand"
                    >
                      {showPw ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                      {showPw ? t(c, "hide_pw") : t(c, "show_pw")}
                    </button>
                  </div>
                  <Input
                    id="auth-password"
                    type={showPw ? "text" : "password"}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t(c, "password_ph")}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "auth-password-err" : undefined}
                    className="rounded-none border-2 border-ink bg-surface text-start font-mono text-sm shadow-hard-sm focus-visible:ring-0 focus-visible:outline-brand focus-visible:outline-2 focus-visible:outline-offset-0"
                  />
                  {errors.password && (
                    <p id="auth-password-err" className="font-mono text-[11px] font-bold text-brand">
                      {t(c, errors.password)}
                    </p>
                  )}
                  {/* self-service reset — R5a item 1 follow-up: without this
                      link the reset flow is unreachable by real users */}
                  {mode === "login" && (
                    <Link
                      href="/forgot-password"
                      className="inline-flex min-h-12 items-center font-mono text-[10px] uppercase tracking-widest text-ink-soft underline decoration-dotted underline-offset-4 transition-colors hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      {t(c, "forgot_link")}
                    </Link>
                  )}
                </div>

                {/* form-level error (stored as key → always current language) */}
                {formErrorKey && (
                  <p
                    role="alert"
                    className="border-2 border-ink bg-surface px-3 py-2 font-mono text-[11px] font-bold text-brand shadow-hard-sm"
                  >
                    {t(c, codeToKey(formErrorKey))}
                  </p>
                )}

                {/* submit */}
                <RetroButton type="submit" tone="primary" disabled={busy} className="w-full font-mono text-xs">
                  {busy ? (
                    <span className="inline-flex items-center gap-2">
                      {t(c, "working")}
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className="inline-block h-3 w-1.5 bg-surface/80" />
                      {mode === "login" ? t(c, "login_btn") : t(c, "register_btn")}
                    </span>
                  )}
                </RetroButton>

                {/* Google — Decision C: honest, only when the deployment opts in */}
                {googleEnabled && (
                  <RetroButton
                    type="button"
                    tone="secondary"
                    disabled={busy}
                    onClick={() => void signIn("google")}
                    className="w-full font-mono text-xs"
                  >
                    {t(c, "google")}
                  </RetroButton>
                )}
              </form>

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
                    ورود به عنوان همکار · Partner Login
                  </Link>
                </p>
              )}
              {mode === "login" && partnerMode && (
                <>
                  <p
                    role="note"
                    className="mt-4 border-2 border-ink bg-mustard/20 px-3 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-ink shadow-hard-sm"
                  >
                    <Handshake className="me-1 inline h-3 w-3" aria-hidden />
                    حالت همکار · partner mode — after sign-in you land on your partner dashboard
                  </p>
                  <p className="mt-3 text-center font-mono text-xs text-ink-soft">
                    <Link
                      href="/login"
                      className={cn(
                        "inline-flex min-h-9 items-center font-bold text-ink underline decoration-2 decoration-line underline-offset-4",
                        "hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      )}
                    >
                      ورود عادی · Standard login
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>

          {/* module meta */}
          <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-widest text-ink-soft/70">
            BYTE.ID · CREDENTIALS.AUTH · JWT.SESSION
          </p>
        </section>
      </div>
    </main>
  );
}

/** Shared ink title bar with window chrome dots + module id + status chip. */
function AuthWindowChrome({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b-2 border-ink bg-ink px-3 py-2">
      <span aria-hidden className="flex gap-1">
        <span className="h-2 w-2 bg-brand" />
        <span className="h-2 w-2 bg-mustard" />
        <span className="h-2 w-2 bg-leaf" />
      </span>
      <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
        {title}
      </span>
      <span className="border border-cream/40 px-1.5 py-0.5 font-pixel text-[8px] leading-none text-mustard">
        SECURE
      </span>
    </div>
  );
}
