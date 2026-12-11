"use client";

import { useState } from "react";
import { Bot, Flame, Save, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { assistantProviders, type AssistantConfig, type AssistantProvider } from "@/lib/assistant/config";
import type { AssistantUsageSummary } from "@/lib/assistant/engine";
import type { ClubExperienceConfig } from "@/lib/club-experience";

export function ClubGrowthAdmin({
  initialExperience,
  initialAssistant,
  providerStatus,
  usageToday,
  section = "all",
}: {
  initialExperience: ClubExperienceConfig;
  initialAssistant: AssistantConfig;
  providerStatus: { geminiKeyConfigured: boolean; openaiKeyConfigured: boolean };
  usageToday: AssistantUsageSummary;
  section?: "all" | "assistant" | "club";
}) {
  const { dir, isFa, text, num } = useAdminLang();
  const { toast } = useToast();
  const [experience, setExperience] = useState<ClubExperienceConfig>(initialExperience);
  const [assistant, setAssistant] = useState<AssistantConfig>(initialAssistant);
  const [savingClub, setSavingClub] = useState(false);
  const [savingBot, setSavingBot] = useState(false);

  async function saveExperience() {
    setSavingClub(true);
    try {
      const res = await fetch("/api/admin/club-experience", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(experience),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { experience: ClubExperienceConfig };
      setExperience(data.experience);
      toast({
        title: text("تنظیمات چالش ماهانه و مزایای کلاب ذخیره شد.", "Club challenge & perks saved."),
      });
    } catch {
      toast({
        title: text("ذخیره تنظیمات بایت کلاب ناموفق بود.", "Could not save club experience settings."),
        variant: "destructive",
      });
    } finally {
      setSavingClub(false);
    }
  }

  async function saveAssistant() {
    setSavingBot(true);
    try {
      const res = await fetch("/api/admin/assistant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assistant),
      });
      if (!res.ok) {
        throw new Error(
          text("مقادیر ورودی را بررسی کن (آدرس API در صورت ثبت باید https:// باشد).", "Check inputs (API URL must start with https://)."),
        );
      }
      const data = (await res.json()) as { config: AssistantConfig };
      setAssistant(data.config);
      toast({
        title: text("تنظیمات چت‌بات هوشمند بایت ذخیره شد.", "BYTE Assistant settings saved."),
      });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("ذخیره تنظیمات چت‌بات ناموفق بود.", "Could not save assistant settings."),
        variant: "destructive",
      });
    } finally {
      setSavingBot(false);
    }
  }

  const assistantCard = (
    <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold sm:text-lg">
                  <Bot className="size-4 text-brand-deep" aria-hidden />
                  {text("مدیریت زیرساخت چت‌بات هوشمند بایت", "BYTE AI Assistant Infrastructure")}
                </h2>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {text(
                    "برای کاربران رایگان هدایت به خرید پلن کلاب/پرو و برای اعضای استودیو پاسخ تخصصی و عمیق ارائه می‌شود.",
                    "Guides free users toward Club/Pro upgrades while delivering full quantitative culinary answers to Pro members.",
                  )}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
                <Switch
                  checked={assistant.enabled}
                  onCheckedChange={(enabled) => setAssistant((c) => ({ ...c, enabled }))}
                />
                <span>{text("فعال‌سازی ویجت چت", "Enable Chat Widget")}</span>
              </label>
            </div>

            {/* Live usage & provider status */}
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-base border border-border/40 bg-cream p-3 text-xs">
                <span className="text-ink-soft">{text("درخواست امروز چت‌بات:", "Requests today:")}</span>
                <p className="mt-1 font-display text-lg font-bold">{num(usageToday.total)}</p>
              </div>
              <div className="rounded-base border border-border/40 bg-cream p-3 text-xs">
                <span className="text-ink-soft">{text("تفکیک سطح‌ها:", "Tier split:")}</span>
                <p className="mt-1 font-mono text-xs font-bold">
                  Free {num(usageToday.byTier.public)} · LAB {num(usageToday.byTier.club)} · Pro {num(usageToday.byTier.pro)}
                </p>
              </div>
              <div className="rounded-base border border-border/40 bg-cream p-3 text-xs">
                <span className="text-ink-soft">GEMINI_API_KEY:</span>
                <p className="mt-1">
                  <Badge variant={providerStatus.geminiKeyConfigured ? "success" : "muted"} size="xs">
                    {providerStatus.geminiKeyConfigured ? text("تنظیم‌شده روی سرور", "Configured") : text("ست نشده (Builtin فعال)", "Not set")}
                  </Badge>
                </p>
              </div>
              <div className="rounded-base border border-border/40 bg-cream p-3 text-xs">
                <span className="text-ink-soft">OPENAI_API_KEY:</span>
                <p className="mt-1">
                  <Badge variant={providerStatus.openaiKeyConfigured ? "success" : "muted"} size="xs">
                    {providerStatus.openaiKeyConfigured ? text("تنظیم‌شده روی سرور", "Configured") : text("ست نشده", "Not set")}
                  </Badge>
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("سرویس‌دهنده مدل (Provider)", "LLM Provider")}
                <Select
                  value={assistant.provider}
                  onValueChange={(provider) => setAssistant((c) => ({ ...c, provider: provider as AssistantProvider }))}
                >
                  <SelectTrigger className="bg-cream text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {assistantProviders.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p === "builtin"
                          ? text("موتور داخلی بایت (بدون نیاز به کلید API)", "Built-in BYTE Culinary Engine")
                          : p === "gemini"
                            ? "Google Gemini API"
                            : "OpenAI-Compatible Endpoint"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <label className="space-y-1 font-body text-xs font-bold">
                {text("نام مدل", "Model identifier")}
                <Input
                  dir="ltr"
                  value={assistant.model}
                  onChange={(e) => setAssistant((c) => ({ ...c, model: e.target.value }))}
                  placeholder="gemini-2.5-flash"
                />
              </label>

              <label className="space-y-1 font-body text-xs font-bold">
                {text("آدرس API سفارشی (اختیاری HTTPS)", "Custom API Base URL (optional HTTPS)")}
                <Input
                  dir="ltr"
                  value={assistant.apiBaseUrl}
                  onChange={(e) => setAssistant((c) => ({ ...c, apiBaseUrl: e.target.value }))}
                  placeholder="https://api.openai.com/v1"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("نام دستیار (فارسی)", "Assistant Name (FA)")}
                <Input
                  dir="rtl"
                  value={assistant.assistantNameFa}
                  onChange={(e) => setAssistant((c) => ({ ...c, assistantNameFa: e.target.value }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("نام دستیار (انگلیسی)", "Assistant Name (EN)")}
                <Input
                  dir="ltr"
                  value={assistant.assistantNameEn}
                  onChange={(e) => setAssistant((c) => ({ ...c, assistantNameEn: e.target.value }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("پیام خوشامدگویی (فارسی)", "Welcome message (FA)")}
                <Input
                  dir="rtl"
                  value={assistant.welcomeFa}
                  onChange={(e) => setAssistant((c) => ({ ...c, welcomeFa: e.target.value }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("پیام خوشامدگویی (انگلیسی)", "Welcome message (EN)")}
                <Input
                  dir="ltr"
                  value={assistant.welcomeEn}
                  onChange={(e) => setAssistant((c) => ({ ...c, welcomeEn: e.target.value }))}
                />
              </label>
            </div>

            {/* Tier Quotas & Visibility */}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("سهمیه روزانه کاربر رایگان", "Free daily messages")}
                <Input
                  dir="ltr"
                  type="number"
                  min={1}
                  max={50}
                  value={assistant.freeDailyLimit}
                  onChange={(e) => setAssistant((c) => ({ ...c, freeDailyLimit: Number(e.target.value) || 4 }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("سهمیه روزانه BYTE LAB", "BYTE LAB daily messages")}
                <Input
                  dir="ltr"
                  type="number"
                  min={1}
                  max={200}
                  value={assistant.clubDailyLimit}
                  onChange={(e) => setAssistant((c) => ({ ...c, clubDailyLimit: Number(e.target.value) || 25 }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("سهمیه روزانه BYTE STUDIO (Pro)", "BYTE STUDIO Pro daily messages")}
                <Input
                  dir="ltr"
                  type="number"
                  min={1}
                  max={1000}
                  value={assistant.proDailyLimit}
                  onChange={(e) => setAssistant((c) => ({ ...c, proDailyLimit: Number(e.target.value) || 120 }))}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 rounded-base border border-border/30 bg-cream p-3 text-xs font-semibold">
              <label className="flex cursor-pointer items-center gap-2">
                <Switch size="sm" checked={assistant.showOnFree} onCheckedChange={(showOnFree) => setAssistant((c) => ({ ...c, showOnFree }))} />
                <span>{text("نمایش برای کاربران رایگان (همراه پیام دعوت به خرید)", "Show to Free users (with upgrade pitch)")}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <Switch size="sm" checked={assistant.showOnClub} onCheckedChange={(showOnClub) => setAssistant((c) => ({ ...c, showOnClub }))} />
                <span>{text("نمایش برای LAB", "Show to BYTE LAB")}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <Switch size="sm" checked={assistant.showOnPro} onCheckedChange={(showOnPro) => setAssistant((c) => ({ ...c, showOnPro }))} />
                <span>{text("نمایش برای STUDIO Pro", "Show to BYTE STUDIO Pro")}</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("متن هدایت نسخه رایگان به خرید پلن پرو (فارسی)", "Free-tier Pro upsell pitch (FA)")}
                <Textarea
                  dir="rtl"
                  rows={2}
                  value={assistant.freeUpsellFa}
                  onChange={(e) => setAssistant((c) => ({ ...c, freeUpsellFa: e.target.value }))}
                  className="bg-cream"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("متن هدایت نسخه رایگان به خرید پلن پرو (انگلیسی)", "Free-tier Pro upsell pitch (EN)")}
                <Textarea
                  dir="ltr"
                  rows={2}
                  value={assistant.freeUpsellEn}
                  onChange={(e) => setAssistant((c) => ({ ...c, freeUpsellEn: e.target.value }))}
                  className="bg-cream"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("پرامپت رفتاری نسخه رایگان (برای API خارجی)", "Free System Prompt")}
                <Textarea
                  dir="ltr"
                  rows={3}
                  value={assistant.freeSystemPrompt}
                  onChange={(e) => setAssistant((c) => ({ ...c, freeSystemPrompt: e.target.value }))}
                  className="bg-cream font-mono text-xs"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("پرامپت رفتاری نسخه پرو (دقیق و حرفه‌ای)", "Pro System Prompt")}
                <Textarea
                  dir="ltr"
                  rows={3}
                  value={assistant.proSystemPrompt}
                  onChange={(e) => setAssistant((c) => ({ ...c, proSystemPrompt: e.target.value }))}
                  className="bg-cream font-mono text-xs"
                />
              </label>
            </div>

            <div className="flex justify-end border-t border-line pt-3">
              <Button type="button" variant="success" size="sm" disabled={savingBot} onClick={() => void saveAssistant()} className="gap-2 font-body text-xs font-bold">
                <Save className="size-4" aria-hidden />
                {savingBot ? text("در حال ذخیره…", "Saving…") : text("ذخیره تنظیمات چت‌بات", "Save chatbot settings")}
              </Button>
            </div>
    </Surface>
  );

  const challengeCard = (
    <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold sm:text-lg">
                  <Sparkles className="size-4 text-brand-deep" aria-hidden />
                  {text("مدیریت چالش ماهانه و مشوق‌های بایت کلاب", "Monthly Challenge & Club Perks")}
                </h2>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {text(
                    "چالش فعال صفحه کلاب، تخفیف فروشگاه اعضا، سقف ارسال رایگان و روزهای هدیه دعوت از دوستان را بدون تغییر کد تنظیم کنید.",
                    "Control the active Club Challenge banner, member shop discount, free shipping threshold and referral rewards.",
                  )}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
                <Switch
                  checked={experience.challenge.enabled}
                  onCheckedChange={(enabled) =>
                    setExperience((c) => ({ ...c, challenge: { ...c.challenge, enabled } }))
                  }
                />
                <span>{text("نمایش چالش روی کلاب", "Show challenge")}</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("عنوان چالش (فارسی)", "Challenge title (FA)")}
                <Input
                  dir="rtl"
                  value={experience.challenge.titleFa}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, titleFa: e.target.value } }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("عنوان چالش (انگلیسی)", "Challenge title (EN)")}
                <Input
                  dir="ltr"
                  value={experience.challenge.titleEn}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, titleEn: e.target.value } }))}
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("توضیح چالش (فارسی)", "Challenge summary (FA)")}
                <Textarea
                  dir="rtl"
                  rows={2}
                  value={experience.challenge.summaryFa}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, summaryFa: e.target.value } }))}
                  className="bg-cream"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("توضیح چالش (انگلیسی)", "Challenge summary (EN)")}
                <Textarea
                  dir="ltr"
                  rows={2}
                  value={experience.challenge.summaryEn}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, summaryEn: e.target.value } }))}
                  className="bg-cream"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("اسلاگ دستور هدف چالش (اختیاری)", "Target recipe slug (optional)")}
                <Input
                  dir="ltr"
                  value={experience.challenge.targetRecipeSlug}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, targetRecipeSlug: e.target.value } }))}
                  placeholder="classic-neapolitan-pizza"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("اسلاگ ابزار چالش", "Target tool slug")}
                <Input
                  dir="ltr"
                  value={experience.challenge.targetToolSlug}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, targetToolSlug: e.target.value } }))}
                  placeholder="pizza-dough"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("تیزر محوشده سرآشپز (فارسی)", "Blurred LAB teaser (FA)")}
                <Textarea
                  dir="rtl"
                  rows={2}
                  value={experience.challenge.proTipTeaserFa}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, proTipTeaserFa: e.target.value } }))}
                  className="bg-cream"
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("تیزر محوشده سرآشپز (انگلیسی)", "Blurred LAB teaser (EN)")}
                <Textarea
                  dir="ltr"
                  rows={2}
                  value={experience.challenge.proTipTeaserEn}
                  onChange={(e) => setExperience((c) => ({ ...c, challenge: { ...c.challenge, proTipTeaserEn: e.target.value } }))}
                  className="bg-cream"
                />
              </label>
            </div>

            <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-4">
              <label className="space-y-1 font-body text-xs font-bold">
                {text("درصد تخفیف اعضای کلاب در فروشگاه", "Shop discount (%)")}
                <Input
                  dir="ltr"
                  type="number"
                  min={0}
                  max={50}
                  value={experience.perks.shopDiscountPct}
                  onChange={(e) =>
                    setExperience((c) => ({ ...c, perks: { ...c.perks, shopDiscountPct: Number(e.target.value) || 0 } }))
                  }
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("سقف ارسال رایگان اعضا (تومان)", "Free shipping floor (Toman)")}
                <Input
                  dir="ltr"
                  type="number"
                  min={0}
                  value={experience.perks.clubFreeShippingToman}
                  onChange={(e) =>
                    setExperience((c) => ({ ...c, perks: { ...c.perks, clubFreeShippingToman: Number(e.target.value) || 0 } }))
                  }
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("کلید تست رایگان ماهانه", "Monthly trial keys")}
                <Input
                  dir="ltr"
                  type="number"
                  min={0}
                  max={10}
                  value={experience.perks.monthlyTrialKeys}
                  onChange={(e) =>
                    setExperience((c) => ({ ...c, perks: { ...c.perks, monthlyTrialKeys: Number(e.target.value) || 0 } }))
                  }
                />
              </label>
              <label className="space-y-1 font-body text-xs font-bold">
                {text("روز هدیه دعوت از دوستان", "Referral bonus (days)")}
                <Input
                  dir="ltr"
                  type="number"
                  min={0}
                  max={90}
                  value={experience.perks.referralBonusDays}
                  onChange={(e) =>
                    setExperience((c) => ({ ...c, perks: { ...c.perks, referralBonusDays: Number(e.target.value) || 0 } }))
                  }
                />
              </label>
            </div>

            <div className="flex justify-end border-t border-line pt-3">
              <Button type="button" variant="success" size="sm" disabled={savingClub} onClick={() => void saveExperience()} className="gap-2 font-body text-xs font-bold">
                <Save className="size-4" aria-hidden />
                {savingClub ? text("در حال ذخیره…", "Saving…") : text("ذخیره چالش و مزایا", "Save challenge & perks")}
              </Button>
            </div>
    </Surface>
  );

  if (section === "assistant") {
    return (
      <div dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-4">
        {assistantCard}
      </div>
    );
  }

  if (section === "club") {
    return (
      <div dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-4">
        {challengeCard}
      </div>
    );
  }

  return (
    <div dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-4">
      <Tabs defaultValue="assistant" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="assistant" className="gap-1.5 font-body text-xs font-bold">
            <Bot className="size-3.5" aria-hidden />
            {text("چت‌بات هوشمند بایت (Pro / Free)", "BYTE AI Chatbot (Pro / Free)")}
          </TabsTrigger>
          <TabsTrigger value="challenge" className="gap-1.5 font-body text-xs font-bold">
            <Flame className="size-3.5" aria-hidden />
            {text("چالش ماهانه و مزایای کلاب", "Monthly Challenge & Perks")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="assistant">{assistantCard}</TabsContent>
        <TabsContent value="challenge">{challengeCard}</TabsContent>
      </Tabs>
    </div>
  );
}
