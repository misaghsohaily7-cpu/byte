"use client";

import Link from "next/link";
import { Clock3, ShieldX, PauseCircle } from "lucide-react";

/**
 * PHASE 3A — honest status pages for pending/rejected/suspended partners.
 * Rejected partners CANNOT resubmit from here (one application per user —
 * an admin can flip the status from /admin/partners); suspended partners
 * see the pause notice. No write surfaces in either state.
 */
export function PartnerStatusView({
  status,
  businessName,
  reviewNote,
  statusChangedAt,
}: {
  status: string;
  businessName: string;
  isFaUser?: boolean;
  /** H2 — admin verdict note (set on the review state machine), shown when present */
  reviewNote?: string | null;
  statusChangedAt?: Date | null;
}) {
  const meta =
    status === "rejected"
      ? {
          icon: ShieldX,
          titleFa: "درخواست شما رد شد",
          titleEn: "Application rejected",
          bodyFa:
            "درخواست همکاری شما پذیرفته نشد. برای پیگیری با پشتیبانی بایت در تماس باشید. امکان ثبت درخواست جدید وجود ندارد.",
          bodyEn:
            "Your partner application was not accepted. Contact BYTE support to follow up — resubmission is not available.",
          accent: "bg-brand",
        }
      : status === "suspended"
        ? {
            icon: PauseCircle,
            titleFa: "حساب همکاری موقتاً غیرفعال است",
            titleEn: "Partnership suspended",
            bodyFa:
              "دسترسی به داشبورد و ثبت محصول/دستور موقتاً غیرفعال است. با تیم بایت تماس بگیرید.",
            bodyEn:
              "Dashboard access and submissions are paused. Reach out to the BYTE team to restore your account.",
            accent: "bg-mustard",
          }
        : {
            icon: Clock3,
            titleFa: "در انتظار بررسی",
            titleEn: "Under review",
            bodyFa:
              "درخواست همکاری شما ثبت شد و در انتظار بررسی تیم بایت است. پس از تأیید، داشبورد همکاری فعال می‌شود.",
            bodyEn:
              "Your application is in — the BYTE team reviews it shortly. The dashboard unlocks on approval.",
            accent: "bg-mustard",
          };
  const Icon = meta.icon;

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16" dir="ltr">
      <div className="border-2 border-ink bg-surface p-8 text-center shadow-hard">
        <span className={`inline-flex h-12 w-12 items-center justify-center border-2 border-ink ${meta.accent}`}>
          <Icon className="h-6 w-6 text-ink" aria-hidden />
        </span>
        <p className="mt-4 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
          {"// PARTNER.STATUS"} · {status.toUpperCase()}
        </p>
        <h1 dir="rtl" className="mt-2 font-display text-2xl font-bold">{meta.titleFa}</h1>
        <p dir="ltr" className="mt-1 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
          {meta.titleEn}
        </p>
        <p dir="rtl" className="mt-4 leading-7 text-ink-soft">{meta.bodyFa}</p>
        <p dir="ltr" className="mt-2 font-mono text-xs leading-5 text-ink-soft">{meta.bodyEn}</p>
        {/* H2 — the admin's verdict note, when the review left one */}
        {reviewNote && (status === "rejected" || status === "suspended") && (
          <div className="mt-4 border-2 border-ink bg-cream p-3 text-right" dir="auto">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
              پیام تیم بایت · TEAM NOTE
            </p>
            <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">{reviewNote}</p>
            {statusChangedAt && (
              <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {new Date(statusChangedAt).toISOString().slice(0, 10)}
              </p>
            )}
          </div>
        )}
        {businessName && (
          <p className="mt-4 border-t-2 border-line pt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {businessName}
          </p>
        )}
        <Link
          href="/"
          className="mt-6 inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
        >
          ← BYTE
        </Link>
      </div>
    </div>
  );
}
