"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { LoaderCircle, LogOut, UserRound } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { usernameSchema } from "@/lib/username";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";

type ErrorCode = "invalid_input" | "username_taken" | "session_expired" | "server" | "network" | null;

export function CompleteUsernameScreen() {
  const { isFa } = useLanguage();
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const search = useSearchParams();
  const [username, setUsername] = useState(session?.user?.username ?? "");
  const [error, setError] = useState<ErrorCode>(null);
  const [busy, setBusy] = useState(false);

  const rawNext = search.get("next") ?? "/me";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/api/")
    ? rawNext
    : "/me";

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login?next=%2Faccount%2Fcomplete-username");
  }, [status, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) {
      setError("invalid_input");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/me/username", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: parsed.data }),
      });
      const payload = (await response.json().catch(() => ({}))) as { username?: string; error?: string };
      if (!response.ok || !payload.username) {
        if (payload.error === "username_taken") setError("username_taken");
        else if (payload.error === "session_expired" || payload.error === "unauthorized" || response.status === 401) setError("session_expired");
        else if (payload.error === "invalid_input" || response.status === 400) setError("invalid_input");
        else setError("server");
        return;
      }
      await update({ username: payload.username });
      router.replace(next);
      router.refresh();
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  }

  const copy = isFa
    ? {
        title: "نام کاربری BYTE را انتخاب کنید",
        subtitle: "این شناسه عمومی است و کنار دیدگاه‌ها و مشارکت‌های شما نمایش داده می‌شود.",
        label: "نام کاربری",
        help: "۳ تا ۳۰ کاراکتر؛ فقط حروف انگلیسی کوچک، عدد و زیرخط.",
        save: "ذخیره و ادامه",
        saving: "در حال ذخیره…",
        invalid: "نام کاربری باید ۳ تا ۳۰ کاراکتر و شامل حروف انگلیسی کوچک، عدد یا زیرخط باشد.",
        taken: "این نام کاربری قبلاً انتخاب شده است.",
        sessionExpired: "نشست شما منقضی شده است. دوباره وارد شوید و ادامه دهید.",
        server: "نام کاربری ذخیره نشد. کمی بعد دوباره تلاش کنید.",
        network: "ذخیره انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.",
        logout: "خروج از حساب",
      }
    : {
        title: "Choose your BYTE username",
        subtitle: "This public handle appears beside your comments and contributions.",
        label: "Username",
        help: "3–30 characters; lowercase English letters, numbers, and underscores only.",
        save: "Save and continue",
        saving: "Saving…",
        invalid: "Use 3–30 lowercase English letters, numbers, or underscores.",
        taken: "That username is already taken.",
        sessionExpired: "Your session expired. Sign in again to continue.",
        server: "The username was not saved. Please try again shortly.",
        network: "Could not save. Check your connection and try again.",
        logout: "Sign out",
      };

  if (status === "loading") {
    return <div className="flex min-h-[70vh] items-center justify-center"><LoaderCircle className="h-5 w-5 animate-spin" aria-label="Loading" /></div>;
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <Card className="w-full max-w-lg gap-0 overflow-hidden bg-cream p-0 shadow-hard-lg">
        <div className="flex items-center justify-between border-b-2 border-border bg-ink px-4 py-3 text-cream">
          <VerticalPixelMark />
          <span dir="ltr" className="font-mono text-[10px] font-bold tracking-widest">BYTE.ID · PUBLIC HANDLE</span>
          <UserRound className="h-4 w-4 text-mustard" aria-hidden />
        </div>
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-7">
          <div>
            <h1 className="font-display text-2xl font-bold">{copy.title}</h1>
            <p className="mt-2 text-sm leading-7 text-ink-soft">{copy.subtitle}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="complete-username" className="font-mono text-xs font-bold uppercase tracking-wider">{copy.label}</Label>
            <div className="flex items-center rounded-base border-2 border-border bg-secondary-background shadow-hard-sm">
              <span dir="ltr" className="px-3 font-mono text-sm text-ink-soft">@</span>
              <Input
                id="complete-username"
                value={username}
                onChange={(event) => setUsername(event.target.value.toLowerCase())}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                minLength={3}
                maxLength={30}
                required
                className="h-12 border-0 bg-transparent font-mono text-sm shadow-none focus-visible:ring-0"
              />
            </div>
            <p className="font-mono text-[10px] leading-relaxed text-ink-soft">{copy.help}</p>
          </div>
          {error && <Alert variant="destructive" role="alert"><AlertDescription className="font-mono text-xs">{error === "username_taken" ? copy.taken : error === "session_expired" ? copy.sessionExpired : error === "server" ? copy.server : error === "network" ? copy.network : copy.invalid}</AlertDescription></Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy} className="text-xs">
              {busy ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />{copy.saving}</> : copy.save}
            </Button>
            <Button type="button" variant="ghost" onClick={() => void signOut({ callbackUrl: "/" })} className="text-xs">
              <LogOut className="h-4 w-4" aria-hidden />{copy.logout}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
