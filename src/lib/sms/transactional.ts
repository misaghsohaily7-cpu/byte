import { db } from "@/lib/db";
import { toPersianDigits } from "@/lib/design/numbers";
import { logError } from "@/lib/logger";
import {
  dispatchBatchSms,
  type BatchDispatchResult,
} from "@/lib/sms/campaigns-repo";
import { normalizeIranMobile } from "@/lib/sms/phone";

export const SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX = "sub_expiry_sms:";

export type TransactionalSmsResult =
  | { ok: true; mode: string; phone: string }
  | {
      ok: false;
      skipped?: boolean;
      reason:
        | "invalid_phone"
        | "empty_message"
        | "sms_provider_not_configured"
        | "sms_dispatch_failed"
        | "unexpected_error";
    };

function formatTomanFa(raw: number | bigint | string | null | undefined): string | null {
  if (raw == null) return null;
  const str = typeof raw === "bigint" ? raw.toString() : String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const grouped = str.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  return toPersianDigits(grouped);
}

function formatCarrierFa(carrier: string | null | undefined): string {
  const normalized = carrier?.trim().toLowerCase() ?? "";
  if (!normalized) return "پست";
  if (normalized === "pishtaz" || normalized === "iran_post" || normalized === "post") {
    return "پست پیشتاز";
  }
  if (normalized === "tipax") return "تیپاکس";
  if (normalized === "courier" || normalized === "peyk" || normalized === "snapp") {
    return "پیک";
  }
  return carrier!.trim();
}

/**
 * Non-blocking transactional single-recipient SMS dispatcher.
 * Reuses the configured campaign SMS provider via `dispatchBatchSms`.
 * Never throws so checkout, settlement, or fulfillment can never be disrupted.
 */
export async function sendTransactionalSms(input: {
  phone: string | null | undefined;
  message: string;
}): Promise<TransactionalSmsResult> {
  const rawPhone = input.phone?.trim() ?? "";
  const normalized = rawPhone ? normalizeIranMobile(rawPhone) : null;
  if (!normalized) {
    return { ok: false, skipped: true, reason: "invalid_phone" };
  }

  const message = input.message.trim();
  if (!message) {
    return { ok: false, skipped: true, reason: "empty_message" };
  }

  try {
    const result: BatchDispatchResult = await dispatchBatchSms({
      phones: [normalized],
      message,
    });
    if (!result.ok) {
      return { ok: false, reason: result.error };
    }
    return { ok: true, mode: result.mode, phone: normalized };
  } catch (error) {
    logError("[sms/transactional] send failed", error);
    return { ok: false, reason: "unexpected_error" };
  }
}

export async function notifyOrderPaidSms(input: {
  recipientPhone: string | null | undefined;
  orderRef: string;
  totalToman?: number | bigint | string | null;
}): Promise<TransactionalSmsResult> {
  const formattedTotal = formatTomanFa(input.totalToman);
  const message = formattedTotal
    ? `بایت: سفارش ${input.orderRef} به مبلغ ${formattedTotal} تومان با موفقیت ثبت و پرداخت شد. سپاس از خرید شما!`
    : `بایت: سفارش ${input.orderRef} با موفقیت ثبت و پرداخت شد. سپاس از خرید شما!`;

  return sendTransactionalSms({
    phone: input.recipientPhone,
    message,
  });
}

export async function notifyOrderShippedSms(input: {
  recipientPhone: string | null | undefined;
  orderRef: string;
  carrier?: string | null;
  trackingCode: string;
}): Promise<TransactionalSmsResult> {
  const tracking = input.trackingCode.trim();
  if (!tracking) {
    return { ok: false, skipped: true, reason: "empty_message" };
  }
  const carrierLabel = formatCarrierFa(input.carrier);
  const message = `بایت: سفارش ${input.orderRef} از طریق ${carrierLabel} ارسال شد. کد رهگیری: ${tracking}`;

  return sendTransactionalSms({
    phone: input.recipientPhone,
    message,
  });
}

export async function notifySubscriptionExpiringSms(input: {
  phone: string | null | undefined;
  planNameFa: string;
  daysLeft: number;
}): Promise<TransactionalSmsResult> {
  const planName = input.planNameFa.trim() || "بایت کلاب";
  const roundedDays = Math.max(1, Math.round(input.daysLeft));
  const message =
    roundedDays <= 1
      ? `بایت کلاب: اشتراک «${planName}» شما تا ۱ روز دیگر به پایان می‌رسد. برای تمدید وارد حساب بایت شوید.`
      : `بایت کلاب: اشتراک «${planName}» شما تا ${toPersianDigits(roundedDays)} روز دیگر به پایان می‌رسد. برای تمدید وارد حساب بایت شوید.`;

  return sendTransactionalSms({
    phone: input.phone,
    message,
  });
}

export interface ExpiringSubscriptionRemindersSummary {
  checked: number;
  eligible: number;
  sent: number;
  skippedAlreadySent: number;
  skippedInvalidPhone: number;
  failed: number;
  dryRun: boolean;
}

/**
 * Finds active subscriptions expiring within `daysBefore` days whose users have
 * a verified SMS identity (`UserIdentity.provider === "sms"`), deduplicates per
 * subscription via `Setting` key `sub_expiry_sms:${subscriptionId}`, and sends
 * a reminder SMS via `sendTransactionalSms`.
 */
export async function sendExpiringSubscriptionReminders(options?: {
  daysBefore?: number;
  dryRun?: boolean;
  now?: Date;
}): Promise<ExpiringSubscriptionRemindersSummary> {
  const daysBefore = Math.min(Math.max(Math.trunc(options?.daysBefore ?? 3), 1), 30);
  const dryRun = Boolean(options?.dryRun);
  const now = options?.now ?? new Date();
  const horizon = new Date(now.getTime() + daysBefore * 86_400_000);

  const candidates = await db.subscription.findMany({
    where: {
      status: "active",
      expiresAt: {
        gt: now,
        lte: horizon,
      },
      user: {
        isActive: true,
        identities: {
          some: { provider: "sms" },
        },
      },
    },
    select: {
      id: true,
      expiresAt: true,
      plan: { select: { nameFa: true } },
      user: {
        select: {
          identities: {
            where: { provider: "sms" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { providerAccountId: true },
          },
        },
      },
    },
    take: 500,
  });

  if (candidates.length === 0) {
    return {
      checked: 0,
      eligible: 0,
      sent: 0,
      skippedAlreadySent: 0,
      skippedInvalidPhone: 0,
      failed: 0,
      dryRun,
    };
  }

  const keys = candidates.map((sub) => `${SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX}${sub.id}`);
  const existingSettings = await db.setting.findMany({
    where: { key: { in: keys } },
    select: { key: true },
  });
  const alreadySentKeys = new Set(existingSettings.map((row) => row.key));

  let eligible = 0;
  let sent = 0;
  let skippedAlreadySent = 0;
  let skippedInvalidPhone = 0;
  let failed = 0;

  for (const sub of candidates) {
    const dedupKey = `${SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX}${sub.id}`;
    if (alreadySentKeys.has(dedupKey)) {
      skippedAlreadySent += 1;
      continue;
    }

    const rawPhone = sub.user.identities[0]?.providerAccountId ?? "";
    const normalizedPhone = normalizeIranMobile(rawPhone);
    if (!normalizedPhone || !sub.expiresAt) {
      skippedInvalidPhone += 1;
      continue;
    }

    eligible += 1;
    if (dryRun) {
      continue;
    }

    const msLeft = sub.expiresAt.getTime() - now.getTime();
    const daysLeft = Math.max(1, Math.ceil(msLeft / 86_400_000));

    const res = await notifySubscriptionExpiringSms({
      phone: normalizedPhone,
      planNameFa: sub.plan.nameFa,
      daysLeft,
    });

    if (res.ok) {
      sent += 1;
      try {
        await db.setting.upsert({
          where: { key: dedupKey },
          create: {
            key: dedupKey,
            value: JSON.stringify({
              sentAt: now.toISOString(),
              expiresAt: sub.expiresAt.toISOString(),
            }),
          },
          update: {
            value: JSON.stringify({
              sentAt: now.toISOString(),
              expiresAt: sub.expiresAt.toISOString(),
            }),
          },
        });
      } catch (error) {
        logError("[sms/transactional] failed to record expiry reminder dedup key", error, {
          subscriptionId: sub.id,
        });
      }
    } else {
      failed += 1;
    }
  }

  return {
    checked: candidates.length,
    eligible,
    sent,
    skippedAlreadySent,
    skippedInvalidPhone,
    failed,
    dryRun,
  };
}
