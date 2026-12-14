import type { ContentAccessLevel, RecipeFamily } from "@/data/types";
import type { AssistantConfig } from "@/lib/assistant/config";
import { isRedisConfigured, redisCommand, redisFixedWindowHit, redisPipeline } from "@/lib/redis";
import { assertSafeOutboundUrl } from "@/lib/ssrf-guard";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";

export interface AssistantLink {
  kind: "recipe" | "tool" | "club";
  href: string;
  label: string;
}

export interface AssistantUpsell {
  title: string;
  body: string;
  ctaHref: string;
  ctaLabel: string;
}

export interface AssistantReplyResult {
  reply: string;
  links: AssistantLink[];
  upsell: AssistantUpsell | null;
  providerUsed: "builtin" | "gemini" | "openai_compatible";
}

export interface AssistantUsageSummary {
  day: string;
  total: number;
  byTier: Record<ContentAccessLevel, number>;
}

const MAX_RATE_KEYS = 2_000;
const MAX_QUOTA_KEYS = 5_000;
const BURST_WINDOW_MS = 60_000;
const BURST_MAX = 12;

const burstStore = new Map<string, { count: number; resetAt: number }>();
const quotaStore = new Map<string, number>();
const dailyStats = {
  day: "",
  total: 0,
  byTier: { public: 0, club: 0, pro: 0 } as Record<ContentAccessLevel, number>,
};

function todayUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

function ensureDailyStatsCurrent() {
  const day = todayUtcDay();
  if (dailyStats.day !== day) {
    dailyStats.day = day;
    dailyStats.total = 0;
    dailyStats.byTier = { public: 0, club: 0, pro: 0 };
  }
}

export function getAssistantUsageToday(): AssistantUsageSummary {
  ensureDailyStatsCurrent();
  return {
    day: dailyStats.day,
    total: dailyStats.total,
    byTier: { ...dailyStats.byTier },
  };
}

export function checkAssistantBurstLimit(identity: string, nowMs = Date.now()): boolean {
  const existing = burstStore.get(identity);
  if (!existing || existing.resetAt <= nowMs) {
    if (burstStore.size >= MAX_RATE_KEYS) {
      const oldestKey = burstStore.keys().next().value;
      if (oldestKey) burstStore.delete(oldestKey);
    }
    burstStore.set(identity, { count: 1, resetAt: nowMs + BURST_WINDOW_MS });
    return true;
  }
  if (existing.count >= BURST_MAX) return false;
  existing.count += 1;
  return true;
}

export function dailyLimitForTier(config: AssistantConfig, tier: ContentAccessLevel): number {
  if (tier === "pro") return config.proDailyLimit;
  if (tier === "club") return config.clubDailyLimit;
  return config.freeDailyLimit;
}

export function isAssistantVisibleForTier(config: AssistantConfig, tier: ContentAccessLevel): boolean {
  if (!config.enabled) return false;
  if (tier === "pro") return config.showOnPro;
  if (tier === "club") return config.showOnClub;
  return config.showOnFree;
}

export function getAssistantRemainingQuota(
  identity: string,
  tier: ContentAccessLevel,
  config: AssistantConfig,
): { limit: number; used: number; remaining: number } {
  const day = todayUtcDay();
  const key = `${day}:${tier}:${identity}`;
  const limit = dailyLimitForTier(config, tier);
  const used = quotaStore.get(key) ?? 0;
  return { limit, used, remaining: Math.max(0, limit - used) };
}

export function consumeAssistantQuota(
  identity: string,
  tier: ContentAccessLevel,
  config: AssistantConfig,
): { allowed: boolean; limit: number; remaining: number } {
  const day = todayUtcDay();
  const key = `${day}:${tier}:${identity}`;
  const limit = dailyLimitForTier(config, tier);
  const used = quotaStore.get(key) ?? 0;
  if (used >= limit) {
    return { allowed: false, limit, remaining: 0 };
  }
  if (quotaStore.size >= MAX_QUOTA_KEYS) {
    const oldestKey = quotaStore.keys().next().value;
    if (oldestKey) quotaStore.delete(oldestKey);
  }
  const nextUsed = used + 1;
  quotaStore.set(key, nextUsed);
  ensureDailyStatsCurrent();
  dailyStats.total += 1;
  dailyStats.byTier[tier] = (dailyStats.byTier[tier] ?? 0) + 1;
  return { allowed: true, limit, remaining: Math.max(0, limit - nextUsed) };
}

export async function checkAssistantBurstLimitAsync(identity: string): Promise<boolean> {
  if (isRedisConfigured()) {
    const allowed = await redisFixedWindowHit(`assistant:burst:${identity}`, BURST_MAX, BURST_WINDOW_MS);
    if (allowed !== null) return allowed;
  }
  return checkAssistantBurstLimit(identity);
}

export async function getAssistantRemainingQuotaAsync(
  identity: string,
  tier: ContentAccessLevel,
  config: AssistantConfig,
): Promise<{ limit: number; used: number; remaining: number }> {
  if (isRedisConfigured()) {
    const day = todayUtcDay();
    const limit = dailyLimitForTier(config, tier);
    const raw = await redisCommand<string | number | null>([
      "GET",
      `assistant:q:${day}:${tier}:${identity}`,
    ]);
    if (raw !== null) {
      const used = Math.max(0, Number(raw) || 0);
      return { limit, used, remaining: Math.max(0, limit - used) };
    }
    return { limit, used: 0, remaining: limit };
  }
  return getAssistantRemainingQuota(identity, tier, config);
}

export async function consumeAssistantQuotaAsync(
  identity: string,
  tier: ContentAccessLevel,
  config: AssistantConfig,
): Promise<{ allowed: boolean; limit: number; remaining: number }> {
  if (isRedisConfigured()) {
    const day = todayUtcDay();
    const limit = dailyLimitForTier(config, tier);
    const key = `assistant:q:${day}:${tier}:${identity}`;
    const currentRaw = await redisCommand<string | number | null>(["GET", key]);
    const currentUsed = Math.max(0, Number(currentRaw ?? 0) || 0);
    if (currentUsed >= limit) {
      return { allowed: false, limit, remaining: 0 };
    }
    const pipe = await redisPipeline([
      ["INCR", key],
      ["EXPIRE", key, 90_000],
      ["INCR", `assistant:stats:${day}:total`],
      ["EXPIRE", `assistant:stats:${day}:total`, 172_800],
      ["INCR", `assistant:stats:${day}:${tier}`],
      ["EXPIRE", `assistant:stats:${day}:${tier}`, 172_800],
    ]);
    if (pipe && pipe.length > 0 && !pipe[0]?.error) {
      const nextUsed = Math.max(1, Number(pipe[0]?.result ?? 1) || 1);
      if (nextUsed > limit) {
        return { allowed: false, limit, remaining: 0 };
      }
      return { allowed: true, limit, remaining: Math.max(0, limit - nextUsed) };
    }
  }
  return consumeAssistantQuota(identity, tier, config);
}

export async function getAssistantUsageTodayAsync(): Promise<AssistantUsageSummary> {
  if (isRedisConfigured()) {
    const day = todayUtcDay();
    const pipe = await redisPipeline([
      ["GET", `assistant:stats:${day}:total`],
      ["GET", `assistant:stats:${day}:public`],
      ["GET", `assistant:stats:${day}:club`],
      ["GET", `assistant:stats:${day}:pro`],
    ]);
    if (pipe && pipe.length === 4 && !pipe.some((item) => item?.error)) {
      return {
        day,
        total: Math.max(0, Number(pipe[0]?.result ?? 0) || 0),
        byTier: {
          public: Math.max(0, Number(pipe[1]?.result ?? 0) || 0),
          club: Math.max(0, Number(pipe[2]?.result ?? 0) || 0),
          pro: Math.max(0, Number(pipe[3]?.result ?? 0) || 0),
        },
      };
    }
  }
  return getAssistantUsageToday();
}

function normalizeQueryTokens(message: string): string[] {
  return message
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 8);
}

function matchRelevantRecipes(recipes: RecipeFamily[], tokens: string[], limit: number): RecipeFamily[] {
  if (!recipes.length || !tokens.length) return [];
  const scored = recipes
    .map((r) => {
      const haystack = `${r.title_fa} ${r.title_en} ${r.category} ${r.tags.join(" ")}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) score += 3;
      }
      if (r.featured) score += 1;
      return { r, score };
    })
    .filter((x) => x.score > 1)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.r);
}

function matchRelevantCalculators(
  calculators: readonly CalculatorDefinition[],
  tokens: string[],
  limit: number,
): CalculatorDefinition[] {
  const live = calculators.filter((c) => c.status === "live");
  if (!tokens.length) return [];
  const scored = live
    .map((c) => {
      const haystack = `${c.nameFa} ${c.nameEn} ${c.descFa} ${c.descEn} ${c.slug} ${c.vertical}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) score += 3;
      }
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.c);
}

export function buildUpsellForTier(
  tier: ContentAccessLevel,
  config: AssistantConfig,
  lang: "fa" | "en",
): AssistantUpsell | null {
  if (tier === "pro") return null;
  const isFa = lang === "fa";
  if (tier === "club") {
    return {
      title: isFa ? "ارتقا به BYTE STUDIO" : "Upgrade to BYTE STUDIO",
      body: isFa
        ? "برای تحلیل کارگاهی، بهای تمام‌شده، تولید انبوه و بیشترین سقف گفت‌وگوی دستیار هوشمند به STUDIO ارتقا دهید."
        : "Unlock workshop costing sheets, commercial batch scaling, and maximum AI quota with BYTE STUDIO.",
      ctaHref: "/club?from=assistant",
      ctaLabel: isFa ? "مشاهده سطح استودیو" : "Explore STUDIO",
    };
  }
  return {
    title: isFa ? "پاسخ عمیق سرآشپز با بایت کلاب" : "Unlock Pro Chef Guidance",
    body: isFa ? config.freeUpsellFa : config.freeUpsellEn,
    ctaHref: "/club?from=assistant",
    ctaLabel: isFa ? "فعال‌سازی اشتراک کلاب" : "Upgrade to Pro",
  };
}

function buildBuiltinReply({
  message,
  lang,
  tier,
  matchedRecipes,
  matchedTools,
}: {
  message: string;
  lang: "fa" | "en";
  tier: ContentAccessLevel;
  matchedRecipes: RecipeFamily[];
  matchedTools: CalculatorDefinition[];
}): string {
  const isFa = lang === "fa";
  const topRecipe = matchedRecipes[0];
  const topTool = matchedTools[0];
  const isBreadOrDough = /خمیر|پیتزا|نان|هیدرات|آرد|sourdough|dough|pizza|bread|hydration|flour/i.test(message);
  const isCoffee = /قهوه|اسپرسو|دم|باریستا|coffee|espresso|brew|pour/i.test(message);
  const isCostOrScale = /هزینه|قیمت|تولید|کارگاه|بچ|cost|batch|scale|workshop|margin/i.test(message);

  if (tier === "pro") {
    const lines: string[] = [];
    lines.push(
      isFa
        ? "تحلیل تخصصی دستیار استودیو بر اساس استانداردهای بایت:"
        : "BYTE STUDIO Pro advisory based on your prompt:",
    );
    if (isBreadOrDough) {
      lines.push(
        isFa
          ? "• برای خمیر دقیق: آرد را پایه ۱۰۰٪ در نظر بگیرید؛ در آردهای قوی ایرانی معمولاً هیدراتاسیون ۶۴٪ تا ۶۸٪ و نمک ۲ تا ۲٫۲٪ بهترین کشسانی را می‌دهد و دمای خمیر نهایی را بین ۲۳ تا ۲۴٫۵ درجه نگه دارید."
          : "• For reliable dough structure: anchor flour at 100%, target 64–68% hydration with 2.0–2.2% salt, and finish mixing near 23–24.5°C desired dough temperature.",
      );
    } else if (isCoffee) {
      lines.push(
        isFa
          ? "• برای عصاره‌گیری متعادل: اسپرسو را از نسبت ۱:۲ در ۲۵–۳۰ ثانیه (دمای ۹۲–۹۴ درجه) یا دم‌آوری دمی را با نسبت ۱:۱۵–۱:۱۶ شروع کنید و بر اساس تلخی/ترشی درجه آسیاب را پله‌ای تنظیم کنید."
          : "• For balanced extraction: start espresso at 1:2 in 25–30s (92–94°C) or filter coffee at 1:15–1:16, dialing grind size one notch per taste test.",
      );
    } else if (isCostOrScale) {
      lines.push(
        isFa
          ? "• برای مقیاس کارگاهی و هزینه: وزن هر چانه × تعداد را با احتساب ۳٪ افت پخت/شکل‌دهی محاسبه کنید و سهم مواد خشک/مرطوب را مستقیم در برگه تولید `/tools/production` ذخیره کنید."
          : "• For commercial scaling & costing: calculate pieces × unit weight plus 3% process loss, then save batch costs inside `/tools/production`.",
      );
    } else {
      lines.push(
        isFa
          ? "• بر اساس کلیدواژه‌های سؤالتان، ساختار مواد و زمان‌سنج‌ها در دستورهای بایت آماده است و می‌توانید با تغییر ضریب مقیاس یا تبدیل واحد دقیق، خروجی استاندارد بگیرید."
          : "• Match your ingredients by exact gram weight and step timing from our curated formulas below for repeatable results.",
      );
    }
    if (topRecipe) {
      lines.push(
        isFa
          ? `• دستور پیشنهادی مرتبط: «${topRecipe.title_fa}» (${topRecipe.prep_min + topRecipe.cook_min} دقیقه، ${topRecipe.variations.length} نسخه).`
          : `• Matched recipe: “${topRecipe.title_en}” (${topRecipe.prep_min + topRecipe.cook_min} min, ${topRecipe.variations.length} variations).`,
      );
    }
    if (topTool) {
      lines.push(
        isFa
          ? `• ابزار دقیق پیشنهادی: ${topTool.nameFa} برای محاسبه سریع و بی‌خطای مقادیر.`
          : `• Recommended tool: ${topTool.nameEn} for instant precision math.`,
      );
    }
    return lines.join("\n");
  }

  if (tier === "club") {
    const lines: string[] = [];
    lines.push(
      isFa
        ? "پیشنهاد دستیار LAB بایت:"
        : "BYTE LAB assistant tip:",
    );
    if (topRecipe) {
      lines.push(
        isFa
          ? `می‌توانید از دستور «${topRecipe.title_fa}» شروع کنید و از نکات عیب‌یابی آن در حالت اجرا بهره ببرید.`
          : `Start with “${topRecipe.title_en}” and use its troubleshooting notes inside Guided Cook Mode.`,
      );
    } else if (topTool) {
      lines.push(
        isFa
          ? `ابزار «${topTool.nameFa}» دقیقاً برای همین محاسبه آماده است.`
          : `Our “${topTool.nameEn}” calculator handles this directly.`,
      );
    } else {
      lines.push(
        isFa
          ? "برای نتیجه یکدست، همه مواد را بر حسب گرم وزن کنید و تایمر هر مرحله را فعال نگه دارید."
          : "Weigh ingredients in grams and run step timers for repeatable results.",
      );
    }
    return lines.join("\n");
  }

  // Free / public tier: concise helpful hint + clear Pro conversion guidance
  if (topRecipe) {
    return isFa
      ? `برای این موضوع می‌توانید نگاهی به «${topRecipe.title_fa}» بیندازید. در سطح رایگان راهنمای خلاصه نمایش داده می‌شود؛ تحلیل کامل فرمول، درصدهای تخصصی و پاسخ‌های کامل دستیار هوشمند برای اعضای کلاب فعال است.`
      : `You can start with “${topRecipe.title_en}”. Free tier shows a brief pointer — full troubleshooting, baker’s math, and deep AI guidance unlock with BYTE LAB / STUDIO.`;
  }
  if (topTool) {
    return isFa
      ? `ابزار «${topTool.nameFa}» می‌تواند محاسبهٔ اولیه را انجام دهد. برای راهنمایی کامل گام‌به‌گام، بهینه‌سازی دما و گفت‌وگوی بیشتر با دستیار تخصصی، پلن کلاب یا استودیو را ببینید.`
      : `Check “${topTool.nameEn}” for the base calculation. Upgrade to BYTE LAB or STUDIO for deep troubleshooting and higher daily AI limits.`;
  }
  return isFa
    ? "در سطح رایگان می‌توانید از دستورهای عمومی و ابزارهای پایه بایت استفاده کنید. اگر تحلیل علمی، درصد دقیق خمیر و قهوه و پاسخ‌های جامع سرآشپز می‌خواهید، عضویت بایت کلاب را فعال کنید."
    : "You can explore BYTE’s public recipes and base calculators for free. For in-depth culinary troubleshooting and extended AI guidance, upgrade to BYTE Club.";
}

async function callGeminiProvider({
  message,
  lang,
  tier,
  config,
  contextSummary,
}: {
  message: string;
  lang: "fa" | "en";
  tier: ContentAccessLevel;
  config: AssistantConfig;
  contextSummary: string;
}): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const systemPrompt = tier === "pro" ? config.proSystemPrompt : config.freeSystemPrompt;
  const maxOutputTokens = tier === "pro" ? 650 : tier === "club" ? 380 : 180;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const model = encodeURIComponent(config.model || "gemini-2.5-flash");
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `System policy (${tier}, language=${lang}):\n${systemPrompt}\n\nMatched BYTE catalog:\n${contextSummary}\n\nUser question:\n${message}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens,
            temperature: tier === "pro" ? 0.35 : 0.45,
          },
        }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiCompatibleProvider({
  message,
  lang,
  tier,
  config,
  contextSummary,
}: {
  message: string;
  lang: "fa" | "en";
  tier: ContentAccessLevel;
  config: AssistantConfig;
  contextSummary: string;
}): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const baseUrl = config.apiBaseUrl.trim().replace(/\/+$/, "");
  if (!apiKey || !baseUrl) return null;

  const targetUrl = `${baseUrl}/chat/completions`;
  const safeTarget = await assertSafeOutboundUrl(targetUrl);
  if (!safeTarget.ok) return null;

  const systemPrompt = tier === "pro" ? config.proSystemPrompt : config.freeSystemPrompt;
  const maxTokens = tier === "pro" ? 650 : tier === "club" ? 380 : 180;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(safeTarget.url.toString(), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model || "gpt-4o-mini",
        max_tokens: maxTokens,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content: `${systemPrompt}\nRespond in ${lang === "fa" ? "Persian" : "English"}.\nRelevant BYTE items:\n${contextSummary}`,
          },
          { role: "user", content: message },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAssistantReply({
  message,
  lang,
  tier,
  config,
  recipes,
  calculators,
  forceBuiltin = false,
}: {
  message: string;
  lang: "fa" | "en";
  tier: ContentAccessLevel;
  config: AssistantConfig;
  recipes: RecipeFamily[];
  calculators: readonly CalculatorDefinition[];
  forceBuiltin?: boolean;
}): Promise<AssistantReplyResult> {
  const tokens = normalizeQueryTokens(message);
  const linkCap = tier === "pro" ? 3 : tier === "club" ? 2 : 1;
  const matchedRecipes = matchRelevantRecipes(recipes, tokens, linkCap);
  const matchedTools = matchRelevantCalculators(calculators, tokens, linkCap);
  const isFa = lang === "fa";

  const links: AssistantLink[] = [];
  for (const r of matchedRecipes) {
    if (links.length >= linkCap) break;
    links.push({
      kind: "recipe",
      href: `/recipes/${r.slug}`,
      label: isFa ? r.title_fa : r.title_en,
    });
  }
  for (const c of matchedTools) {
    if (links.length >= linkCap + (tier === "pro" ? 1 : 0)) break;
    links.push({
      kind: "tool",
      href: `/tools/${c.slug}`,
      label: isFa ? c.nameFa : c.nameEn,
    });
  }

  const contextSummary =
    links.map((l) => `- [${l.kind}] ${l.label} (${l.href})`).join("\n") || "General BYTE culinary catalog";

  let providerUsed: AssistantReplyResult["providerUsed"] = "builtin";
  let reply: string | null = null;

  if (!forceBuiltin && config.provider === "gemini") {
    reply = await callGeminiProvider({ message, lang, tier, config, contextSummary });
    if (reply) providerUsed = "gemini";
  } else if (!forceBuiltin && config.provider === "openai_compatible") {
    reply = await callOpenAiCompatibleProvider({ message, lang, tier, config, contextSummary });
    if (reply) providerUsed = "openai_compatible";
  }

  if (!reply) {
    reply = buildBuiltinReply({
      message,
      lang,
      tier,
      matchedRecipes,
      matchedTools,
    });
  }

  return {
    reply,
    links,
    upsell: buildUpsellForTier(tier, config, lang),
    providerUsed,
  };
}
