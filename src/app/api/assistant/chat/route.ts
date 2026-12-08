import { NextResponse } from "next/server";
import { z } from "zod";
import { getAssistantConfig, toPublicAssistantConfig } from "@/lib/assistant/config";
import {
  buildUpsellForTier,
  checkAssistantBurstLimitAsync,
  consumeAssistantQuotaAsync,
  generateAssistantReply,
  getAssistantRemainingQuotaAsync,
  isAssistantVisibleForTier,
} from "@/lib/assistant/engine";
import { resolveViewer } from "@/lib/membership";
import { trustedClientIp } from "@/lib/request-security";
import { buildSiteShellSnapshot } from "@/lib/site-content";
import { CALCULATORS } from "@/lib/tools/calculator-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postSchema = z.object({
  message: z.string().trim().min(1).max(500),
  lang: z.enum(["fa", "en"]).default("fa"),
  pathname: z.string().max(160).optional(),
});

function resolveIdentity(request: Request, userId: string | null): string {
  if (userId) return `u:${userId}`;
  const ip = trustedClientIp(request.headers);
  return ip ? `ip:${ip}` : "anon";
}

export async function GET(request: Request) {
  const [viewer, config] = await Promise.all([resolveViewer(), getAssistantConfig()]);
  const identity = resolveIdentity(request, viewer.userId);
  const visible = isAssistantVisibleForTier(config, viewer.accessLevel);
  const quota = await getAssistantRemainingQuotaAsync(identity, viewer.accessLevel, config);

  return NextResponse.json(
    {
      enabled: config.enabled,
      visible,
      tier: viewer.accessLevel,
      remaining: quota.remaining,
      limit: quota.limit,
      config: toPublicAssistantConfig(config),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const [viewer, config] = await Promise.all([resolveViewer(), getAssistantConfig()]);
  if (!isAssistantVisibleForTier(config, viewer.accessLevel)) {
    return NextResponse.json({ error: "assistant_unavailable" }, { status: 403 });
  }

  const identity = resolveIdentity(request, viewer.userId);
  if (!(await checkAssistantBurstLimitAsync(identity))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const { message, lang } = parsed.data;
  const quota = await consumeAssistantQuotaAsync(identity, viewer.accessLevel, config);
  if (!quota.allowed) {
    const isFa = lang === "fa";
    return NextResponse.json({
      reply: isFa
        ? "سهمیه گفت‌وگوی امروزت در این سطح به پایان رسید. با ارتقا به بایت کلاب یا استودیو سقف بالاتری دریافت می‌کنی."
        : "You reached today’s chat limit for this tier. Upgrade to BYTE LAB or STUDIO Pro for higher limits.",
      links: [{ kind: "club", href: "/club?from=assistant-limit", label: isFa ? "مشاهده پلن‌ها" : "View plans" }],
      upsell: buildUpsellForTier(viewer.accessLevel, config, lang),
      tier: viewer.accessLevel,
      remaining: 0,
      limit: quota.limit,
      quotaExceeded: true,
    });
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

  return NextResponse.json({
    ...result,
    tier: viewer.accessLevel,
    remaining: quota.remaining,
    limit: quota.limit,
    quotaExceeded: false,
  });
}
