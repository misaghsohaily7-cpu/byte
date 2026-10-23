"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * /admin/login form (R4a) — utilitarian, LTR, same design tokens.
 *
 * Owner-input hygiene (Task 32/32-c lineage): the password is TRIMMED
 * before submit and the eye toggle is one click away — the two failure
 * modes that parked the owner login (invisible trailing space, unread
 * password) are structurally removed on the admin surface. The public
 * /login is untouched.
 */
export function AdminLoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", {
      redirect: false,
      identifier: identifier.trim(),
      password: password.trim(),
    });
    setBusy(false);
    if (res?.ok) {
      router.push("/admin");
      router.refresh();
    } else {
      setError("Sign-in failed — email/password mismatch.");
    }
  }

  return (
    <div
      dir="ltr"
      className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-grotesk),sans-serif]"
    >
      <div className="w-full max-w-sm">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-brand" aria-hidden />
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
            BYTE · ADMIN
          </span>
        </div>

        {notice && (
          <p role="status" className="border-2 border-mustard bg-mustard/20 p-2 font-mono text-xs text-crust">
            {notice}
          </p>
        )}
        <form
          onSubmit={onSubmit}
          className="space-y-4 surface-raised p-6"
          aria-label="Admin sign-in"
        >
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest">
            Sign in
          </h1>

          <div className="space-y-1.5">
            <Label htmlFor="admin-email" className="font-mono text-xs uppercase tracking-wider">
              Email or username
            </Label>
            <Input
              id="admin-email"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="h-10 border-2 border-ink bg-cream font-mono text-sm"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-password" className="font-mono text-xs uppercase tracking-wider">
              Password
            </Label>
            <div className="relative">
              <Input
                id="admin-password"
                type={showPw ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 border-2 border-ink bg-cream pr-10 font-mono text-sm"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
              Pasted values are trimmed automatically. Eye icon = read what you submit.
            </p>
            {/* R5a item 1 follow-up — shared reset flow (public retro page) */}
            <Link
              href="/forgot-password"
              className="inline-block font-mono text-[10px] uppercase tracking-widest text-ink-soft underline decoration-dotted underline-offset-4 transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Forgot your password?
            </Link>
          </div>

          {error && (
            <p role="alert" className="border-2 border-brand bg-brand/10 p-2 font-mono text-xs text-brand-deep">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={busy}
            className="h-10 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
          >
            {busy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              "Enter panel"
            )}
          </Button>
        </form>

        <p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          <a href="/" className="underline hover:text-ink">← back to site</a>
        </p>
      </div>
    </div>
  );
}
