"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Link2, LoaderCircle } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function GoogleAccountLinkCard() {
  const { isFa } = useLanguage();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startLink() {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/auth/link/google", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        const message = data.error === "reauthentication_failed"
          ? (isFa ? "رمز فعلی درست نیست." : "The current password is incorrect.")
          : data.error === "google_unavailable"
            ? (isFa ? "ورود گوگل هنوز در این محیط فعال نشده است." : "Google sign-in is not configured in this environment.")
            : data.error === "account_link_unavailable"
              ? (isFa ? "این حساب امکان اتصال گوگل ندارد." : "This account cannot link Google sign-in.")
              : (isFa ? "اتصال شروع نشد؛ دوباره تلاش کنید." : "Could not start linking. Please try again.");
        setError(message);
        return;
      }
      await signIn("google", { callbackUrl: "/me?google=linked" }, { prompt: "select_account" });
    } catch {
      setError(isFa ? "ارتباط برقرار نشد؛ دوباره تلاش کنید." : "Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); void startLink(); }}
      className="space-y-3 rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow"
      aria-label={isFa ? "اتصال حساب گوگل" : "Link Google account"}
    >
      <div className="flex items-center gap-2 font-bold text-ink">
        <Link2 className="h-4 w-4 text-brand-deep" aria-hidden />
        <h3>{isFa ? "اتصال حساب گوگل" : "Link Google account"}</h3>
      </div>
      <p className="text-sm leading-6 text-ink-soft">
        {isFa
          ? "برای اتصال امن، ابتدا رمز BYTE را دوباره وارد کنید؛ سپس با همان ایمیل تأییدشده در گوگل ادامه دهید."
          : "Re-enter your BYTE password, then continue with a Google account that has the same verified email."}
      </p>
      <Input
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        maxLength={256}
        aria-label={isFa ? "رمز فعلی BYTE" : "Current BYTE password"}
        placeholder={isFa ? "رمز فعلی BYTE" : "Current BYTE password"}
        className="h-11 border-2 border-border bg-cream"
      />
      {error && <p role="alert" className="text-sm text-brand-deep">{error}</p>}
      <Button
        type="submit"
        variant="mustard"
        disabled={busy || !password}
        className="w-full font-body text-sm font-bold normal-case tracking-normal"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {isFa ? "ادامه با گوگل" : "Continue with Google"}
      </Button>
    </form>
  );
}
