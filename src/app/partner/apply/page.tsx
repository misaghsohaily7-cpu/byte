import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Handshake } from "lucide-react";
import { requirePartnerPageUser } from "@/lib/partner-guard";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "همکاری با بایت — Partner access",
  robots: { index: false, follow: false },
};

/**
 * /partner/apply — partner onboarding is admin-provisioned.
 * Existing partners redirect to /partner; non-partners see instructions to contact Admin.
 */
export default async function PartnerApplyPage() {
  const viewer = await requirePartnerPageUser("/partner/apply");
  const existing = await getPartnerByUserId(viewer.userId);
  if (existing) {
    redirect("/partner");
  }

  return (
    <div dir="rtl" className="mx-auto flex min-h-[70vh] w-full max-w-2xl items-center px-4 py-12">
      <Surface variant="raised" className="w-full space-y-4 bg-cream p-6 sm:p-8">
        <div className="flex items-center gap-2 text-brand-deep">
          <Handshake className="size-5 shrink-0" aria-hidden />
          <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">
            ثبت‌نام همکار تجاری توسط مدیر سایت انجام می‌شود
          </h1>
        </div>
        <p className="font-body text-sm leading-7 text-ink-soft">
          ساخت حساب همکار تجاری (پارتنر) و اختصاص نام کاربری و رمز عبور به‌صورت مستقیم از طریق پنل مدیریت بایت انجام می‌شود. اگر به‌عنوان تامین‌کننده یا همکار با بایت قرارداد دارید، نام کاربری و رمز ورود اختصاصی‌تان را از مدیر سایت دریافت کنید و از صفحه ورود همکاران وارد شوید.
        </p>
        <p dir="ltr" className="font-mono text-xs leading-6 text-ink-soft">
          Partner accounts are provisioned directly by BYTE Admin. If you already received credentials, sign in via Partner Login.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button asChild variant="mustard" size="sm" className="font-body text-xs font-bold">
            <Link href="/login?mode=partner">ورود همکاران · Partner Login</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
            <Link href="/contact">تماس با مدیریت بایت</Link>
          </Button>
        </div>
      </Surface>
    </div>
  );
}
