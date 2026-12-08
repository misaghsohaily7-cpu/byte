import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dispatchBatchSms: vi.fn(),
  logError: vi.fn(),
  subscriptionFindMany: vi.fn(),
  settingFindMany: vi.fn(),
  settingUpsert: vi.fn(),
}));

vi.mock("@/lib/sms/campaigns-repo", () => ({
  dispatchBatchSms: h.dispatchBatchSms,
}));

vi.mock("@/lib/logger", () => ({
  logError: h.logError,
}));

vi.mock("@/lib/db", () => ({
  db: {
    subscription: {
      findMany: h.subscriptionFindMany,
    },
    setting: {
      findMany: h.settingFindMany,
      upsert: h.settingUpsert,
    },
  },
}));

import {
  notifyOrderPaidSms,
  notifyOrderShippedSms,
  notifySubscriptionExpiringSms,
  sendExpiringSubscriptionReminders,
  sendTransactionalSms,
  SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX,
} from "./transactional";

describe("transactional SMS helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.dispatchBatchSms.mockResolvedValue({
      ok: true,
      mode: "dev_simulated",
      sentCount: 1,
      failedCount: 0,
    });
    h.subscriptionFindMany.mockResolvedValue([]);
    h.settingFindMany.mockResolvedValue([]);
    h.settingUpsert.mockResolvedValue({});
  });

  it("normalizes phone numbers, dispatches via dispatchBatchSms, and never throws on provider failure", async () => {
    const ok = await sendTransactionalSms({
      phone: "۰۹۱۲۳۴۵۶۷۸۹",
      message: "پیام تست بایت",
    });
    expect(ok).toEqual({ ok: true, mode: "dev_simulated", phone: "+989123456789" });
    expect(h.dispatchBatchSms).toHaveBeenCalledWith({
      phones: ["+989123456789"],
      message: "پیام تست بایت",
    });

    const badPhone = await sendTransactionalSms({ phone: "12345", message: "سلام" });
    expect(badPhone).toEqual({ ok: false, skipped: true, reason: "invalid_phone" });

    const emptyMsg = await sendTransactionalSms({ phone: "09123456789", message: "   " });
    expect(emptyMsg).toEqual({ ok: false, skipped: true, reason: "empty_message" });
    expect(h.dispatchBatchSms).toHaveBeenCalledTimes(1);

    h.dispatchBatchSms.mockRejectedValueOnce(new Error("network down"));
    const caught = await sendTransactionalSms({
      phone: "09123456789",
      message: "پیام تست",
    });
    expect(caught).toEqual({ ok: false, reason: "unexpected_error" });
    expect(h.logError).toHaveBeenCalledTimes(1);
  });

  it("formats Persian order-paid, order-shipped, and subscription-expiring SMS messages", async () => {
    await notifyOrderPaidSms({
      recipientPhone: "09120001122",
      orderRef: "BYTE-ORD-42",
      totalToman: "1250000",
    });
    expect(h.dispatchBatchSms).toHaveBeenLastCalledWith({
      phones: ["+989120001122"],
      message: expect.stringContaining("BYTE-ORD-42"),
    });
    expect(h.dispatchBatchSms.mock.calls.at(-1)?.[0].message).toContain("۱٬۲۵۰٬۰۰۰ تومان");

    await notifyOrderShippedSms({
      recipientPhone: "09120001122",
      orderRef: "BYTE-ORD-42",
      carrier: "pishtaz",
      trackingCode: "POST-889900",
    });
    const shippedMsg = h.dispatchBatchSms.mock.calls.at(-1)?.[0].message as string;
    expect(shippedMsg).toContain("BYTE-ORD-42");
    expect(shippedMsg).toContain("پست پیشتاز");
    expect(shippedMsg).toContain("POST-889900");

    await notifySubscriptionExpiringSms({
      phone: "09120001122",
      planNameFa: "بایت کلاب ماهانه",
      daysLeft: 3,
    });
    const expiryMsg = h.dispatchBatchSms.mock.calls.at(-1)?.[0].message as string;
    expect(expiryMsg).toContain("بایت کلاب ماهانه");
    expect(expiryMsg).toContain("۳ روز");
  });

  it("deduplicates expiring subscription reminders via Setting key and supports dryRun", async () => {
    const now = new Date("2026-12-08T10:00:00.000Z");
    const expiresSoon = new Date("2026-12-10T10:00:00.000Z");

    h.subscriptionFindMany.mockResolvedValue([
      {
        id: "sub-already-sent",
        expiresAt: expiresSoon,
        plan: { nameFa: "بایت کلاب" },
        user: { identities: [{ providerAccountId: "+989121111111" }] },
      },
      {
        id: "sub-send-now",
        expiresAt: expiresSoon,
        plan: { nameFa: "بایت پرو" },
        user: { identities: [{ providerAccountId: "09122222222" }] },
      },
      {
        id: "sub-bad-phone",
        expiresAt: expiresSoon,
        plan: { nameFa: "بایت کلاب" },
        user: { identities: [{ providerAccountId: "invalid" }] },
      },
    ]);
    h.settingFindMany.mockResolvedValue([
      { key: `${SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX}sub-already-sent` },
    ]);

    const dryResult = await sendExpiringSubscriptionReminders({
      daysBefore: 3,
      dryRun: true,
      now,
    });
    expect(dryResult).toEqual({
      checked: 3,
      eligible: 1,
      sent: 0,
      skippedAlreadySent: 1,
      skippedInvalidPhone: 1,
      failed: 0,
      dryRun: true,
    });
    expect(h.dispatchBatchSms).not.toHaveBeenCalled();
    expect(h.settingUpsert).not.toHaveBeenCalled();

    const liveResult = await sendExpiringSubscriptionReminders({
      daysBefore: 3,
      dryRun: false,
      now,
    });
    expect(liveResult).toEqual({
      checked: 3,
      eligible: 1,
      sent: 1,
      skippedAlreadySent: 1,
      skippedInvalidPhone: 1,
      failed: 0,
      dryRun: false,
    });
    expect(h.dispatchBatchSms).toHaveBeenCalledTimes(1);
    expect(h.dispatchBatchSms).toHaveBeenCalledWith({
      phones: ["+989122222222"],
      message: expect.stringContaining("بایت پرو"),
    });
    expect(h.settingUpsert).toHaveBeenCalledWith({
      where: { key: `${SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX}sub-send-now` },
      create: {
        key: `${SUBSCRIPTION_EXPIRY_SMS_KEY_PREFIX}sub-send-now`,
        value: expect.stringContaining(expiresSoon.toISOString()),
      },
      update: {
        value: expect.stringContaining(expiresSoon.toISOString()),
      },
    });
  });
});
