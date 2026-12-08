import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  parseCustomIranPhones,
  smsAudienceSegments,
  smsCampaignProviders,
  type SmsAudienceCounts,
  type SmsAudienceSegment,
  type SmsCampaignHistoryEntry,
  type SmsCampaignProvider,
} from "@/lib/sms/campaigns";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { formatLocalIranPhone, normalizeIranMobile } from "@/lib/sms/phone";
import { assertSafeOutboundUrl } from "@/lib/ssrf-guard";

export const SMS_CAMPAIGN_HISTORY_KEY = "sms_campaign_history_v1";

const historyEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  audience: z.enum(smsAudienceSegments),
  messagePreview: z.string(),
  recipientCount: z.number().int().min(0),
  sentCount: z.number().int().min(0),
  failedCount: z.number().int().min(0),
  segments: z.number().int().min(0),
  provider: z.enum(smsCampaignProviders),
  actorEmail: z.string(),
  createdAt: z.string(),
});

async function loadActiveSmsIdentities() {
  const now = new Date();
  return db.userIdentity.findMany({
    where: {
      provider: "sms",
      user: { isActive: true, smsOptOut: false, role: { not: "admin" } },
    },
    select: {
      providerAccountId: true,
      user: {
        select: {
          smsOptOut: true,
          partner: { select: { status: true } },
          subscriptions: {
            where: {
              status: "active",
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });
}

export async function getSmsAudienceCounts(): Promise<SmsAudienceCounts> {
  try {
    const rows = await loadActiveSmsIdentities();
    let all = 0;
    let club = 0;
    let nonMembers = 0;
    let partners = 0;
    for (const row of rows) {
      if ((row.user as { smsOptOut?: boolean }).smsOptOut) continue;
      if (!normalizeIranMobile(row.providerAccountId)) continue;
      all += 1;
      if (row.user.subscriptions.length > 0) club += 1;
      else nonMembers += 1;
      if (row.user.partner?.status === "approved") partners += 1;
    }
    return {
      all_sms_users: all,
      club_members: club,
      non_members: nonMembers,
      partners,
    };
  } catch {
    return { all_sms_users: 0, club_members: 0, non_members: 0, partners: 0 };
  }
}

export async function resolveSmsAudiencePhones(
  audience: SmsAudienceSegment,
  customPhonesRaw = "",
): Promise<string[]> {
  if (audience === "custom_numbers") {
    const parsed = parseCustomIranPhones(customPhonesRaw).slice(0, 1000);
    if (parsed.length === 0) return [];
    const optedOutRows =
      (await db.userIdentity.findMany({
        where: {
          provider: "sms",
          providerAccountId: { in: parsed },
          user: { smsOptOut: true },
        },
        select: { providerAccountId: true },
      })) ?? [];
    if (optedOutRows.length === 0) return parsed;
    const optedOutSet = new Set(
      optedOutRows
        .map((r) => normalizeIranMobile(r.providerAccountId))
        .filter((p): p is string => Boolean(p)),
    );
    return parsed.filter((phone) => !optedOutSet.has(phone));
  }
  const rows = await loadActiveSmsIdentities();
  const phones = new Set<string>();
  for (const row of rows) {
    if ((row.user as { smsOptOut?: boolean }).smsOptOut) continue;
    const phone = normalizeIranMobile(row.providerAccountId);
    if (!phone) continue;
    if (audience === "all_sms_users") phones.add(phone);
    else if (audience === "club_members" && row.user.subscriptions.length > 0) phones.add(phone);
    else if (audience === "non_members" && row.user.subscriptions.length === 0) phones.add(phone);
    else if (audience === "partners" && row.user.partner?.status === "approved") phones.add(phone);
  }
  return Array.from(phones).slice(0, 1000);
}

export type BatchDispatchMode = SmsCampaignProvider | "dry_run";

export type BatchDispatchResult =
  | {
      ok: true;
      mode: BatchDispatchMode;
      sentCount: number;
      failedCount: number;
    }
  | { ok: false; error: "sms_provider_not_configured" | "sms_dispatch_failed" };

export async function dispatchBatchSms(input: {
  phones: string[];
  message: string;
  dryRun?: boolean;
}): Promise<BatchDispatchResult> {
  if (input.dryRun || input.phones.length === 0) {
    return { ok: true, mode: "dry_run", sentCount: 0, failedCount: 0 };
  }

  const config = await getSmsAuthConfig();
  const apiKey = process.env.SMS_API_KEY?.trim() ?? "";

  if (config.provider === "dev_local") {
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "sms_provider_not_configured" };
    }
    return {
      ok: true,
      mode: "dev_simulated",
      sentCount: input.phones.length,
      failedCount: 0,
    };
  }

  const sender = config.senderNumber.trim();

  if (config.provider === "custom_webhook") {
    const safeTarget = await assertSafeOutboundUrl(config.customWebhookUrl);
    if (!safeTarget.ok) {
      return { ok: false, error: "sms_provider_not_configured" };
    }

    const chunkSize = 200;
    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < input.phones.length; i += chunkSize) {
      const rawBatch = input.phones.slice(i, i + chunkSize);
      const localBatch = rawBatch.map(formatLocalIranPhone);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const res = await fetch(safeTarget.url.toString(), {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            phones: rawBatch,
            localPhones: localBatch,
            message: input.message,
            sender: sender || undefined,
            app: "BYTE",
            type: "campaign",
          }),
          signal: controller.signal,
        });
        if (res.ok) sentCount += rawBatch.length;
        else failedCount += rawBatch.length;
      } catch (error) {
        console.error("[sms/dispatchBatchSms:custom_webhook]", error);
        failedCount += rawBatch.length;
      } finally {
        clearTimeout(timer);
      }
    }

    if (sentCount === 0 && failedCount > 0) {
      return { ok: false, error: "sms_dispatch_failed" };
    }
    return { ok: true, mode: "custom_webhook", sentCount, failedCount };
  }

  if (
    config.provider !== "kavenegar" &&
    config.provider !== "sms_ir" &&
    config.provider !== "melipayamak"
  ) {
    return { ok: false, error: "sms_provider_not_configured" };
  }

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "sms_provider_not_configured" };
    }
    return {
      ok: true,
      mode: "dev_simulated",
      sentCount: input.phones.length,
      failedCount: 0,
    };
  }

  const chunkSize = config.provider === "kavenegar" ? 200 : 100;
  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < input.phones.length; i += chunkSize) {
    const batch = input.phones.slice(i, i + chunkSize).map(formatLocalIranPhone);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      let res: Response;
      if (config.provider === "kavenegar") {
        const body = new URLSearchParams({
          receptor: batch.join(","),
          message: input.message,
        });
        if (sender) {
          body.set("sender", sender);
        }
        res = await fetch(
          `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/sms/send.json`,
          {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: body.toString(),
            signal: controller.signal,
          },
        );
      } else if (config.provider === "sms_ir") {
        res = await fetch("https://api.sms.ir/v1/send/bulk", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
          },
          body: JSON.stringify({
            ...(sender && /^\d+$/.test(sender) ? { lineNumber: Number(sender) } : {}),
            messageText: input.message,
            mobiles: batch,
          }),
          signal: controller.signal,
        });
      } else {
        res = await fetch(
          `https://console.melipayamak.com/api/send/advanced/${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...(sender ? { from: sender } : {}),
              to: batch,
              text: input.message,
            }),
            signal: controller.signal,
          },
        );
      }

      if (res.ok) sentCount += batch.length;
      else failedCount += batch.length;
    } catch (error) {
      console.error(`[sms/dispatchBatchSms:${config.provider}]`, error);
      failedCount += batch.length;
    } finally {
      clearTimeout(timer);
    }
  }

  if (sentCount === 0 && failedCount > 0) {
    return { ok: false, error: "sms_dispatch_failed" };
  }
  return { ok: true, mode: config.provider, sentCount, failedCount };
}

/** Backwards-compatible alias for `dispatchBatchSms`. */
export const dispatchKavenegarBatchSms = dispatchBatchSms;

export async function listSmsCampaignHistory(): Promise<SmsCampaignHistoryEntry[]> {
  try {
    const row = await db.setting.findUnique({
      where: { key: SMS_CAMPAIGN_HISTORY_KEY },
      select: { value: true },
    });
    if (!row?.value) return [];
    const parsed = JSON.parse(row.value) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items: SmsCampaignHistoryEntry[] = [];
    for (const item of parsed) {
      const checked = historyEntrySchema.safeParse(item);
      if (checked.success) items.push(checked.data);
    }
    return items.slice(0, 50);
  } catch {
    return [];
  }
}

export async function appendSmsCampaignHistory(
  entry: Omit<SmsCampaignHistoryEntry, "id" | "createdAt">,
): Promise<SmsCampaignHistoryEntry> {
  const existing = await listSmsCampaignHistory();
  const record: SmsCampaignHistoryEntry = {
    ...entry,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  const next = [record, ...existing].slice(0, 50);
  await db.setting.upsert({
    where: { key: SMS_CAMPAIGN_HISTORY_KEY },
    create: { key: SMS_CAMPAIGN_HISTORY_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });
  return record;
}
