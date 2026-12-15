"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useAdminLang } from "@/lib/admin/use-admin-lang";

export function AdminPartnerPreviewBanner({ businessName }: { businessName?: string }) {
  const { dir, text } = useAdminLang();
  const links = [
    { href: "/admin", fa: "پنل مدیر اصلی", en: "Admin Panel" },
    { href: "/admin/partners", fa: "مدیریت همکاران", en: "Manage Partners" },
    { href: "/creator/panel", fa: "پنل کریتور", en: "Creator Panel" },
    { href: "/me", fa: "پنل کاربر", en: "User Panel" },
    { href: "/partner/apply", fa: "فرم درخواست همکاری", en: "Partner Apply Form" },
  ] as const;

  return (
    <div dir={dir} className="border-b-2 border-border bg-mustard px-4 py-2.5 text-ink-on-accent">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-body text-xs font-bold">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          <span>
            {text("حالت پیش‌نمایش مدیر اصلی — در حال مشاهدهٔ پنل همکار", "Admin Preview Mode — Viewing Partner Panel")}
            {businessName ? ` (${businessName})` : ""}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-base border-2 border-border bg-surface px-2.5 py-0.5 font-body text-[11px] font-bold text-ink transition-colors hover:bg-cream"
            >
              {text(item.fa, item.en)}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
