import { z } from "zod";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { getAssistantConfig, toPublicAssistantConfig } from "@/lib/assistant/config";
import {
  buildUpsellForTier,
  checkAssistantBurstLimitAsync,
  consumeAssistantQuotaAsync,
  generateAssistantReply,
  getAssistantRemainingQuotaAsync,
  isAssistantVisibleForTier,
} from "@/lib/assistant/engine";
import { readBoundedJson } from "@/lib/bounded-json";
import { resolveViewer } from "@/lib/membership";
import { trustedClientIp } from "@/lib/request-security";
import { buildSiteShellSnapshot } from "@/lib/site-content";
import { CALCULATORS } from "@/lib/tools/calculator-registry";

export const dynamic = "force-dynamic";

const postSchema = z
  .object({
    message: z.string().trim().min(1).max(500),
    lang: z.enum(["fa", "en"]).default("fa"),
  })
  .strict();

function resolveIdentity(request: Request, userId: string | null): string {
  if (userId) return `u:${userId}`;
  const ip = trustedClientIp(request.headers);
  return ip ? `ip:${ip}` : "anon";
}

/** GET /api/v1/assistant/chat — tier visibility & daily quota for web/mobile clients. */
export async function GET(request: Request) {
  const [viewer, config] = await Promise.all([resolveViewer(), getAssistantConfig()]);
  const identity = resolveIdentity(request, viewer.userId);
  const visible = isAssistantVisibleForTier(config, viewer.accessLevel);
  const quota = await getAssistantRemainingQuotaAsync(identity, viewer.accessLevel, config);

  return v1Ok(
    {
      enabled: config.enabled,
      visible,
      tier: viewer.accessLevel,
      remaining: quota.remaining,
      limit: quota.limit,
      config: toPublicAssistantConfig(config),
    },
    { cache: "private" },
  );
}

/** POST /api/v1/assistant/chat — tier-aware culinary AI reply for mobile & API clients. */
export async function POST(request: Request) {
  const [viewer, config] = await Promise.all([resolveViewer(), getAssistantConfig()]);
  if (!isAssistantVisibleForTier(config, viewer.accessLevel)) {
    return v1Error("assistant_unavailable", 403);
  }

  const identity = resolveIdentity(request, viewer.userId);
  if (!(await checkAssistantBurstLimitAsync(identity))) {
    return v1Error("rate_limited", 429);
  }

  const bounded = await readBoundedJson(request, 8192);
  if (!bounded.ok) {
    return v1Error(
      bounded.reason === "too_large" ? "payload_too_large" : "invalid_json",
      bounded.reason === "too_large" ? 413 : 400,
    );
  }
  const parsed = postSchema.safeParse(bounded.value);
  if (!parsed.success) {
    return v1Error("invalid_input", 400);
  }

  const { message, lang } = parsed.data;
  const quota = await consumeAssistantQuotaAsync(identity, viewer.accessLevel, config);
  if (!quota.allowed) {
    const isFa = lang === "fa";
    return v1Ok(
      {
        reply: isFa
          ? "سهمیه گفت‌وگوی امروزت در این سطح به پایان رسید. با ارتقا به بایت کلاب یا استودیو سقف بالاتری دریافت می‌کنی."
          : "You reached today’s chat limit for this tier. Upgrade to BYTE LAB or STUDIO Pro for higher limits.",
        links: [{ kind: "club", href: "/club?from=assistant-limit", label: isFa ? "مشاهده پلن‌ها" : "View plans" }],
        upsell: buildUpsellForTier(viewer.accessLevel, config, lang),
        tier: viewer.accessLevel,
        remaining: 0,
        limit: quota.limit,
        quotaExceeded: true,
      },
      { cache: "private" },
    );
  }

  const snapshot = await buildSiteShellSnapshot();
  const result = await generateAssistantReply({
    message,
    lang,
    tier: viewer.accessLevel,
    config,
    recipes: snapshot.recipes,
    calculators: CALCULATORS,
  });

  return v1Ok(
    {
      ...result,
      tier: viewer.accessLevel,
      remaining: quota.remaining,
      limit: quota.limit,
      quotaExceeded: false,
    },
    { cache: "private" },
  );
}
