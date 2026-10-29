"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle, Rocket, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * /admin/setup form (R4a) — one-shot first-admin bootstrap.
 * Gates live server-side (token + zero-admins) — this form talks to
 * POST /api/admin/setup and surfaces honest error codes.
 */
export function AdminSetupForm() {
  const [setupToken, setSetupToken] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [verificationUrl, setVerificationUrl] = useState<string | null>(null);

  const errorText: Record<string, string> = {
    setup_token_invalid: "Setup token rejected — paste it again (trim happens server-side).",
    setup_locked: "Setup is locked — an admin already exists.",
    email_taken: "That email is already registered.",
    username_taken: "That username is already registered.",
    invalid_input: "Check all fields, including a username of 3–30 lowercase letters, numbers, or underscores.",
    server_error: "Server error — check dev.log and retry.",
    email_unavailable: "Email delivery is unavailable. No admin account was kept; configure email and retry.",
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          username: username.trim(),
          password: password,
          setupToken: setupToken.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string; verificationUrl?: string };
      if (res.status === 201) {
        setVerificationUrl(data.verificationUrl ?? null);
        setDone(true);
      } else {
        setError(errorText[data.error ?? ""] ?? `Failed (${res.status}).`);
      }
    } catch {
      setError("Network error — is the dev server up?");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div dir="ltr" className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-grotesk),sans-serif]">
        <div className="w-full max-w-sm border-2 border-leaf-deep bg-surface p-6 shadow-hard">
          <div className="mb-3 flex items-center gap-2">
            <Rocket className="h-5 w-5 text-leaf-deep" aria-hidden />
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest text-leaf-deep">
              Admin created
            </h1>
          </div>
          <p className="mb-4 font-mono text-xs leading-relaxed text-ink-soft">
            <strong className="text-ink">{email.trim()}</strong> now holds the
            ADMIN role. Verify this email before signing in. Setup is locked
            after account creation — keep the credentials in your password manager.
          </p>
          {verificationUrl ? (
            <Button asChild className="mb-3 h-10 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-ink shadow-hard-sm">
              <Link href={`${new URL(verificationUrl).pathname}${new URL(verificationUrl).search}`}>Verify email</Link>
            </Button>
          ) : null}
          <Button
            asChild
            className="h-10 w-full border-2 border-ink bg-ink font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            <Link href="/admin/login">Sign in now →</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div dir="ltr" className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-grotesk),sans-serif]">
      <div className="w-full max-w-sm">
        <div className="mb-4">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
            BYTE · ADMIN · FIRST-RUN
          </span>
        </div>
        <form
          onSubmit={onSubmit}
          className="space-y-4 surface-raised p-6"
          aria-label="First admin setup"
        >
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest">
            Create first admin
          </h1>
          <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
            One-shot bootstrap. Requires the setup token + an admin-free users
            table. This page locks itself forever once the admin exists.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="setup-token" className="font-mono text-xs uppercase tracking-wider">
              Setup token
            </Label>
            <div className="relative">
              <Input
                id="setup-token"
                type={showToken ? "text" : "password"}
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                className="h-10 border-2 border-ink bg-cream pr-10 font-mono text-xs"
                required
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? "Hide token" : "Show token"}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="setup-name" className="font-mono text-xs uppercase tracking-wider">
              Display name
            </Label>
            <Input
              id="setup-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 border-2 border-ink bg-cream font-mono text-sm"
              required
              minLength={2}
              maxLength={40}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="setup-email" className="font-mono text-xs uppercase tracking-wider">
              Email
            </Label>
            <Input
              id="setup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 border-2 border-ink bg-cream font-mono text-sm"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="setup-username" className="font-mono text-xs uppercase tracking-wider">
              Public username
            </Label>
            <Input
              id="setup-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              placeholder="byte_admin"
              className="h-10 border-2 border-ink bg-cream font-mono text-sm"
              required
              minLength={3}
              maxLength={30}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="setup-password" className="font-mono text-xs uppercase tracking-wider">
              Password
            </Label>
            <div className="relative">
              <Input
                id="setup-password"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 border-2 border-ink bg-cream pr-10 font-mono text-sm"
                required
                minLength={8}
                maxLength={72}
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
              Min 8 chars. Trimmed server-side — trailing-space clipboard ghosts
              cannot happen here.
            </p>
          </div>

          <div className="flex items-center gap-2 border-2 border-ink bg-surface-dim p-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">Role</span>
            <span className="border border-ink bg-brand px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-surface">
              admin
            </span>
            <span className="font-mono text-[10px] text-ink-soft">(fixed for first-run)</span>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-1.5 border-2 border-brand bg-brand/10 p-2 font-mono text-xs text-brand-deep">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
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
              "Create admin (one-shot)"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
