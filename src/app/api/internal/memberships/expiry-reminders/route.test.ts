import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  sendExpiringSubscriptionReminders: vi.fn(),
}));

vi.mock("@/lib/sms/transactional", () => ({
  sendExpiringSubscriptionReminders: h.sendExpiringSubscriptionReminders,
}));

import { POST } from "./route";

describe("internal membership expiry reminder cron endpoint", () => {
  const savedReminderSecret = process.env.BYTE_MEMBERSHIP_REMINDER_SECRET;
  const savedCronSecret = process.env.BYTE_CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BYTE_MEMBERSHIP_REMINDER_SECRET = "test-membership-reminder-secret";
    delete process.env.BYTE_CRON_SECRET;
    h.sendExpiringSubscriptionReminders.mockResolvedValue({
      checked: 4,
      eligible: 2,
      sent: 2,
      skippedAlreadySent: 1,
      skippedInvalidPhone: 1,
      failed: 0,
      dryRun: false,
    });
  });

  afterEach(() => {
    if (savedReminderSecret === undefined) delete process.env.BYTE_MEMBERSHIP_REMINDER_SECRET;
    else process.env.BYTE_MEMBERSHIP_REMINDER_SECRET = savedReminderSecret;
    if (savedCronSecret === undefined) delete process.env.BYTE_CRON_SECRET;
    else process.env.BYTE_CRON_SECRET = savedCronSecret;
  });

  it("fails closed with 503 when neither secret is configured", async () => {
    delete process.env.BYTE_MEMBERSHIP_REMINDER_SECRET;
    delete process.env.BYTE_CRON_SECRET;

    const response = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders", {
        method: "POST",
      }),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "scheduler_not_configured" });
    expect(h.sendExpiringSubscriptionReminders).not.toHaveBeenCalled();
  });

  it("rejects missing or invalid bearer tokens with 401", async () => {
    const missing = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders", {
        method: "POST",
      }),
    );
    expect(missing.status).toBe(401);

    const wrong = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders", {
        method: "POST",
        headers: { authorization: "Bearer wrong-token" },
      }),
    );
    expect(wrong.status).toBe(401);
    expect(h.sendExpiringSubscriptionReminders).not.toHaveBeenCalled();
  });

  it("runs expiry reminders with valid bearer secret and disables caching", async () => {
    const response = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders", {
        method: "POST",
        headers: { authorization: "Bearer test-membership-reminder-secret" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(h.sendExpiringSubscriptionReminders).toHaveBeenCalledWith({
      dryRun: false,
      daysBefore: undefined,
    });
    expect(await response.json()).toEqual({
      ok: true,
      scanned: 4,
      sent: 2,
      skipped: 2,
      eligible: 2,
      failed: 0,
      dryRun: false,
    });
  });

  it("supports ?dryRun=1 query flag and BYTE_CRON_SECRET fallback", async () => {
    delete process.env.BYTE_MEMBERSHIP_REMINDER_SECRET;
    process.env.BYTE_CRON_SECRET = "shared-cron-secret";
    h.sendExpiringSubscriptionReminders.mockResolvedValueOnce({
      checked: 3,
      eligible: 1,
      sent: 0,
      skippedAlreadySent: 2,
      skippedInvalidPhone: 0,
      failed: 0,
      dryRun: true,
    });

    const response = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders?dryRun=1&daysBefore=5", {
        method: "POST",
        headers: { authorization: "Bearer shared-cron-secret" },
      }),
    );

    expect(response.status).toBe(200);
    expect(h.sendExpiringSubscriptionReminders).toHaveBeenCalledWith({
      dryRun: true,
      daysBefore: 5,
    });
    expect(await response.json()).toEqual({
      ok: true,
      scanned: 3,
      sent: 0,
      skipped: 2,
      eligible: 1,
      failed: 0,
      dryRun: true,
    });
  });

  it("supports JSON body { dryRun: true, daysBefore }", async () => {
    h.sendExpiringSubscriptionReminders.mockResolvedValueOnce({
      checked: 2,
      eligible: 1,
      sent: 0,
      skippedAlreadySent: 1,
      skippedInvalidPhone: 0,
      failed: 0,
      dryRun: true,
    });

    const response = await POST(
      new Request("https://byte.test/api/internal/memberships/expiry-reminders", {
        method: "POST",
        headers: {
          authorization: "Bearer test-membership-reminder-secret",
          "content-type": "application/json",
        },
        body: JSON.stringify({ dryRun: true, daysBefore: 7 }),
      }),
    );

    expect(response.status).toBe(200);
    expect(h.sendExpiringSubscriptionReminders).toHaveBeenCalledWith({
      dryRun: true,
      daysBefore: 7,
    });
    expect(await response.json()).toEqual({
      ok: true,
      scanned: 2,
      sent: 0,
      skipped: 1,
      eligible: 1,
      failed: 0,
      dryRun: true,
    });
  });
});
