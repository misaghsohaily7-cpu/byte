"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, Check, Gift, Instagram, Users } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/context/language-context";

export interface JoinClientProps {
  displayName: string;
  avatar: string | null;
  instagramHandle: string | null;
  followers: string | null;
  registerHref: string;
}

const BENEFITS_FA = [
  "تأیید سریع حساب کریتور",
  "بررسی و انتشار اولویت‌دار اولین دستورهای شما",
  "عضویت در جامعهٔ کریتورهای آشپزی بایت",
] as const;

const BENEFITS_EN = [
  "Fast-track verification",
  "Priority approval for your first recipes",
  "Join a community of food creators",
] as const;

export function JoinClient({
  displayName,
  avatar,
  instagramHandle,
  followers,
  registerHref,
}: JoinClientProps) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const benefits = isFa ? BENEFITS_FA : BENEFITS_EN;
  const fallbackInitial = (displayName.replace(/^@/, "") || "?").slice(0, 1).toUpperCase();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6" dir={isFa ? "rtl" : "ltr"}>
      <h1 className="mt-2 flex items-center gap-2.5 font-display text-3xl font-bold sm:text-4xl">
        <Gift className="size-8 shrink-0 text-brand-deep" aria-hidden />
        <span>
          {isFa
            ? `«${displayName} شما را به بایت دعوت کرده است»`
            : `${displayName} invited you to BYTE`}
        </span>
      </h1>
      <p className="mt-2 text-ink-soft">
        {isFa
          ? "به جامعهٔ کریتورهای آشپزی بایت بپیوندید و دستورپخت‌های خود را منتشر کنید."
          : "Join our community of food creators and publish your recipes."}
      </p>

      {/* referrer card */}
      <Card className="mt-6 bg-cream">
        <CardContent className="flex flex-wrap items-center gap-4 p-4">
          <Avatar className="size-16 shrink-0">
            {avatar ? <AvatarImage src={avatar} alt="" /> : null}
            <AvatarFallback className="font-mono text-xl font-bold">
              {fallbackInitial}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex items-center gap-1.5 font-semibold">
                <span>{displayName}</span>
                <BadgeCheck
                  className="h-4 w-4 text-brand"
                  aria-label={isFa ? "کریتور تأییدشده" : "Verified creator"}
                />
              </p>
              <Badge variant="outline" size="xs">
                {isFa ? "کریتور تأییدشده" : "Verified creator"}
              </Badge>
            </div>
            <p className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
              {instagramHandle && (
                <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <Instagram className="h-3 w-3" aria-hidden />@{instagramHandle}
                </span>
              )}
              {followers && (
                <span className="inline-flex items-center gap-1 font-body text-xs">
                  <Users className="h-3 w-3" aria-hidden />
                  {isFa ? `${followers} دنبال‌کننده` : `${followers} followers`}
                </span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* benefits */}
      <ul className="mt-6 space-y-2">
        {benefits.map((benefit) => (
          <li key={benefit} className="flex items-center gap-2 text-sm">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-base border-2 border-border bg-leaf-deep text-surface">
              <Check className="h-3 w-3" aria-hidden />
            </span>
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button asChild size="lg" variant="default">
          <Link href={registerHref}>
            <span>{isFa ? "ساخت حساب کاربری" : "Create your account"}</span>
            <Arrow className="size-4" aria-hidden />
          </Link>
        </Button>
        <p className={isFa ? "font-body text-xs text-ink-soft" : "font-mono text-[11px] text-ink-soft"}>
          {isFa ? "حساب کاربری دارید؟ " : "Already have an account? "}
          <Link href="/login" className="underline hover:text-ink">
            {isFa ? "ورود به حساب" : "Sign in"}
          </Link>
        </p>
      </div>
    </div>
  );
}
