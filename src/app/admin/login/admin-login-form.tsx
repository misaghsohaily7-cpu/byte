"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";

/**
 * /admin/login form (R4a) — utilitarian, LTR, same design tokens.
 *
 * Passwords are submitted exactly as entered, matching registration,
 * password changes and recovery. The eye toggle helps inspect pasted input.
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
      password,
    });
    setBusy(false);
    if (res?.ok) {
      router.push("/admin/security");
      router.refresh();
    } else {
      setError("Sign-in failed — email/password mismatch.");
    }
  }

  return (
    <main lang="en" dir="ltr"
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
          <p role="status" lang="fa" dir="rtl" className="mb-3 rounded-base border-2 border-mustard bg-mustard/20 p-2 font-mono text-xs text-crust">
            {notice}
          </p>
        )}
        <Surface variant="raised" asChild className="space-y-4 p-6">
        <form
          onSubmit={onSubmit}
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
              className="font-mono"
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
                className="min-h-11 pe-12 font-mono"
                required
              />
              <Button
                type="button"
                variant="link"
                onClick={() => setShowPw((v) => !v)}
                aria-pressed={showPw}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute inset-y-0 end-1 my-auto size-10 border-0 p-0 text-ink-soft no-underline hover:text-ink hover:no-underline"
              >
                {showPw ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </Button>
            </div>
            <p className="font-mono text-xs leading-relaxed text-ink-soft">
              Pasted values are trimmed automatically. Eye icon = read what you submit.
            </p>
            {/* R5a item 1 follow-up — shared reset flow (public retro page) */}
            <Link
              href="/forgot-password"
              className="inline-block font-mono text-xs uppercase tracking-widest text-ink-soft underline decoration-dotted underline-offset-4 transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Forgot your password?
            </Link>
          </div>

          {error && (
            <p role="alert" className="rounded-base border-2 border-brand-deep bg-brand/10 p-2 font-mono text-xs text-brand-deep">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={busy}
            className="w-full"
          >
            {busy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              "Enter panel"
            )}
          </Button>
        </form>
        </Surface>

        <p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          <a href="/" className="underline hover:text-ink">← back to site</a>
        </p>
      </div>
    </main>
  );
}
