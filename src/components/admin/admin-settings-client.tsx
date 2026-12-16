"use client";

import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { AuthProvidersAdmin } from "@/components/admin/auth-providers-admin";
import { GatingToggleCard } from "@/components/admin/gating-toggle-card";
import { NutritionAccessAdmin, type AdminHealthRecipeRow } from "@/components/admin/nutrition-access-admin";
import { SiteControlCenter, type HeroCurationCandidates } from "@/components/admin/site-control-center";
import { SmsCampaignsAdmin } from "@/components/admin/sms-campaigns-admin";
import { ChangePasswordCard } from "@/components/auth/change-password-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type { NutritionPolicy } from "@/lib/nutrition-policy-shared";
import type { TagWithUsage } from "@/lib/repositories/taxonomy";
import type { SiteConfig } from "@/lib/site-config";
import type { SmsAuthConfig } from "@/lib/sms/config";

const ROLE_LABELS: Record<string, { fa: string; en: string }> = {
  admin: { fa: "مدیر اصلی", en: "Admin" },
  editor: { fa: "کریتور / تحریریه", en: "Creator / Editor" },
  staff: { fa: "کریتور / تحریریه", en: "Creator / Staff" },
  influencer: { fa: "کریتور", en: "Creator" },
  user: { fa: "کاربر", en: "User" },
};

export function AdminSettingsClient({
  email,
  role,
  sessionVersion,
  gatingEnabled,
  isAdmin,
  siteConfig,
  nutritionPolicy,
  healthRecipes = [],
  heroCandidates,
  adminTags = [],
  smsConfig,
  smsKeyConfigured = false,
  googleConfigured = false,
}: {
  email: string;
  role: string;
  sessionVersion: number;
  gatingEnabled: boolean;
  isAdmin: boolean;
  siteConfig: SiteConfig | null;
  nutritionPolicy?: NutritionPolicy | null;
  healthRecipes?: AdminHealthRecipeRow[];
  heroCandidates?: HeroCurationCandidates;
  adminTags?: TagWithUsage[];
  smsConfig?: SmsAuthConfig | null;
  smsKeyConfigured?: boolean;
  googleConfigured?: boolean;
}) {
  const { dir, text, num } = useAdminLang();
  const rolePair = ROLE_LABELS[role];
  const roleLabel = rolePair ? text(rolePair.fa, rolePair.en) : role;

  return (
    <div className="space-y-6" dir={dir}>
      <AdminPageHeader
        kicker="BYTE · SITE CONTROL CENTER"
        title={text("تنظیمات و کنترل‌سنتر سایت", "Settings & Site Control Center")}
        subtitle={text(
          "مدیریت امنیت حساب، قفل عضویت بایت کلاب و تنظیمات بدون کدنویسی صفحه اصلی",
          "Account security, BYTE Club gating and no-code homepage configuration",
        )}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <ChangePasswordCard tone="admin" />
          <GatingToggleCard initialEnabled={gatingEnabled} />
        </div>
        <Surface variant="raised" className="space-y-3 p-4">
          <h2 className="font-display text-base font-bold text-ink">
            {text("اطلاعات حساب مدیر", "Account Details")}
          </h2>
          <dl className="space-y-2.5 font-body text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-soft">{text("ایمیل", "Email")}</dt>
              <dd dir="ltr" className="font-mono">{email || "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">{text("نقش", "Role")}</dt>
              <dd>
                <Badge variant="muted" size="xs" className="font-body">
                  {roleLabel}
                </Badge>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-soft">{text("نسخه نشست", "Session version")}</dt>
              <dd dir="ltr" className="font-mono">{num(sessionVersion)}</dd>
            </div>
          </dl>
          <p className="border-t-2 border-line pt-2.5 text-xs leading-6 text-ink-soft">
            {text(
              "تغییر رمز عبور نسخه نشست را افزایش می‌دهد و تمام نشست‌های قبلی را برای امنیت بیشتر خارج می‌کند.",
              "Changing your password increments the session version and signs out all previous sessions.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="xs" className="font-body text-xs font-bold">
              <Link href="/admin/users">{text("مدیریت کاربران و نقش‌ها", "User management")}</Link>
            </Button>
            {isAdmin && (
              <>
                <Button asChild variant="mustard" size="xs" className="font-body text-xs font-bold">
                  <Link href="/admin/assistant">{text("تنظیمات چت‌بات هوشمند", "AI Chatbot Settings")}</Link>
                </Button>
                <Button asChild variant="outline" size="xs" className="font-body text-xs font-bold">
                  <Link href="/admin/club">{text("مدیریت بایت کلاب", "BYTE Club")}</Link>
                </Button>
              </>
            )}
          </div>
        </Surface>
      </div>

      {isAdmin && smsConfig && (
        <>
          <AuthProvidersAdmin
            initialSmsConfig={smsConfig}
            smsKeyConfigured={smsKeyConfigured}
            googleConfigured={googleConfigured}
          />
          <SmsCampaignsAdmin smsConfig={smsConfig} smsKeyConfigured={smsKeyConfigured} />
        </>
      )}

      {isAdmin && nutritionPolicy && (
        <NutritionAccessAdmin initialPolicy={nutritionPolicy} healthRecipes={healthRecipes} />
      )}

      {isAdmin && siteConfig && (
        <SiteControlCenter
          initialConfig={siteConfig}
          heroCandidates={heroCandidates}
          adminTags={adminTags}
        />
      )}
    </div>
  );
}
