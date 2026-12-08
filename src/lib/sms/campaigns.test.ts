import { afterEach, describe, expect, it, vi } from "vitest";
import { smsAuthConfigSchema, type SmsAuthConfig } from "./config";
import {
  estimateSmsSegments,
  parseCustomIranPhones,
  smsCampaignRequestSchema,
} from "./campaigns";

const mocks = vi.hoisted(() => ({
  getSmsAuthConfig: vi.fn<() => Promise<SmsAuthConfig>>(),
  assertSafeOutboundUrl: vi.fn(),
  requireAdmin: vi.fn(),
  userFindUnique: vi.fn(),
  settingFindUnique: vi.fn(),
  settingUpsert: vi.fn(),
  userIdentityFindMany: vi.fn(),
}));

vi.mock("@/lib/sms/config", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sms/config")>();
  return {
    ...original,
    getSmsAuthConfig: mocks.getSmsAuthConfig,
  };
});

vi.mock("@/lib/ssrf-guard", () => ({
  assertSafeOutboundUrl: mocks.assertSafeOutboundUrl,
}));

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: mocks.userFindUnique },
    setting: {
      findUnique: mocks.settingFindUnique,
      upsert: mocks.settingUpsert,
    },
    userIdentity: { findMany: mocks.userIdentityFindMany },
  },
}));

import {
  dispatchBatchSms,
  dispatchKavenegarBatchSms,
  getSmsAudienceCounts,
  resolveSmsAudiencePhones,
} from "./campaigns-repo";
import { POST as postSmsCampaign } from "@/app/api/admin/sms-campaigns/route";

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Promotional SMS helpers & validation", () => {
  it("estimates Unicode Persian and ASCII SMS segments accurately", () => {
    const shortFa = "سلام! تخفیف ویژه بایت";
    expect(estimateSmsSegments(shortFa)).toEqual({
      chars: shortFa.length,
      segments: 1,
      isUnicode: true,
    });

    const longFa = "ا".repeat(135);
    expect(estimateSmsSegments(longFa)).toEqual({
      chars: 135,
      segments: 3, // ceil(135 / 67)
      isUnicode: true,
    });

    const shortEn = "BYTE flash sale is live at byte.food";
    expect(estimateSmsSegments(shortEn)).toEqual({
      chars: shortEn.length,
      segments: 1,
      isUnicode: false,
    });
  });

  it("normalizes and deduplicates Iranian mobile lists across delimiters", () => {
    const parsed = parseCustomIranPhones(
      "09123456789, +989123456789\n۰۹۳۵۱۲۳۴۵۶۷؛ 12345 09129998877",
    );
    expect(parsed).toEqual(["+989123456789", "+989351234567", "+989129998877"]);
  });

  it("validates custom phone requirements and single test numbers", () => {
    const missingCustom = smsCampaignRequestSchema.safeParse({
      title: "تست",
      audience: "custom_numbers",
      message: "سلام این یک پیامک تست است",
      customPhones: "not-a-phone",
    });
    expect(missingCustom.success).toBe(false);

    const validTest = smsCampaignRequestSchema.safeParse({
      title: "تست",
      audience: "all_sms_users",
      message: "پیامک آزمایشی بایت",
      testPhone: "09123456789",
    });
    expect(validTest.success).toBe(true);

    const badTest = smsCampaignRequestSchema.safeParse({
      title: "تست",
      audience: "all_sms_users",
      message: "پیامک آزمایشی بایت",
      testPhone: "999",
    });
    expect(badTest.success).toBe(false);
  });
});

describe("Multi-provider batch SMS dispatch", () => {
  it("preserves dispatchKavenegarBatchSms alias for dispatchBatchSms", () => {
    expect(dispatchKavenegarBatchSms).toBe(dispatchBatchSms);
  });

  it("dispatches via kavenegar with form-urlencoded payload", async () => {
    vi.stubEnv("SMS_API_KEY", "kav-key-123");
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "kavenegar", senderNumber: "2000500666" }),
    );
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await dispatchBatchSms({
      phones: ["+989123456789", "+989351234567"],
      message: "تخفیف ویژه بایت",
    });

    expect(res).toEqual({ ok: true, mode: "kavenegar", sentCount: 2, failedCount: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.kavenegar.com/v1/kav-key-123/sms/send.json");
    expect(init.method).toBe("POST");
    expect(String(init.body)).toContain("receptor=09123456789%2C09351234567");
    expect(String(init.body)).toContain("sender=2000500666");
  });

  it("dispatches via sms_ir bulk endpoint with x-api-key header", async () => {
    vi.stubEnv("SMS_API_KEY", "smsir-key-456");
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "sms_ir", senderNumber: "30007732" }),
    );
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await dispatchBatchSms({
      phones: ["+989123456789"],
      message: "انتشار دستور جدید بایت",
    });

    expect(res).toEqual({ ok: true, mode: "sms_ir", sentCount: 1, failedCount: 0 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.sms.ir/v1/send/bulk");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      "x-api-key": "smsir-key-456",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      lineNumber: 30007732,
      messageText: "انتشار دستور جدید بایت",
      mobiles: ["09123456789"],
    });
  });

  it("dispatches via melipayamak advanced endpoint", async () => {
    vi.stubEnv("SMS_API_KEY", "meli-key-789");
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "melipayamak", senderNumber: "50004001" }),
    );
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await dispatchBatchSms({
      phones: ["+989123456789", "+989129998877"],
      message: "کمپین فصلی بایت",
    });

    expect(res).toEqual({ ok: true, mode: "melipayamak", sentCount: 2, failedCount: 0 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://console.melipayamak.com/api/send/advanced/meli-key-789");
    expect(JSON.parse(String(init.body))).toEqual({
      from: "50004001",
      to: ["09123456789", "09129998877"],
      text: "کمپین فصلی بایت",
    });
  });

  it("dispatches via custom_webhook with SSRF guard and redirect: error", async () => {
    vi.stubEnv("SMS_API_KEY", "hook-secret");
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({
        provider: "custom_webhook",
        customWebhookUrl: "https://hooks.byte.food/sms",
        senderNumber: "BYTE",
      }),
    );
    mocks.assertSafeOutboundUrl.mockResolvedValue({
      ok: true,
      url: new URL("https://hooks.byte.food/sms"),
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await dispatchBatchSms({
      phones: ["+989123456789"],
      message: "پیامک وب‌هوک بایت",
    });

    expect(res).toEqual({ ok: true, mode: "custom_webhook", sentCount: 1, failedCount: 0 });
    expect(mocks.assertSafeOutboundUrl).toHaveBeenCalledWith("https://hooks.byte.food/sms");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://hooks.byte.food/sms");
    expect(init.redirect).toBe("error");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer hook-secret",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      phones: ["+989123456789"],
      localPhones: ["09123456789"],
      message: "پیامک وب‌هوک بایت",
      sender: "BYTE",
      app: "BYTE",
      type: "campaign",
    });
  });

  it("blocks custom_webhook dispatch when SSRF guard rejects the target URL", async () => {
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({
        provider: "custom_webhook",
        customWebhookUrl: "https://hooks.byte.food/sms",
      }),
    );
    mocks.assertSafeOutboundUrl.mockResolvedValue({ ok: false, reason: "blocked_ip" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await dispatchBatchSms({
      phones: ["+989123456789"],
      message: "پیامک تست",
    });

    expect(res).toEqual({ ok: false, error: "sms_provider_not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("simulates dev_local in non-prod and fails closed in production", async () => {
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "dev_local" }),
    );
    vi.stubEnv("NODE_ENV", "test");
    await expect(
      dispatchBatchSms({ phones: ["+989123456789"], message: "تست محلی" }),
    ).resolves.toEqual({ ok: true, mode: "dev_simulated", sentCount: 1, failedCount: 0 });

    vi.stubEnv("NODE_ENV", "production");
    await expect(
      dispatchBatchSms({ phones: ["+989123456789"], message: "تست تولید" }),
    ).resolves.toEqual({ ok: false, error: "sms_provider_not_configured" });
  });

  it("fails closed in production when SMS_API_KEY is missing for non-webhook providers", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMS_API_KEY", "");
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "sms_ir" }),
    );
    await expect(
      dispatchBatchSms({ phones: ["+989123456789"], message: "تست بدون کلید" }),
    ).resolves.toEqual({ ok: false, error: "sms_provider_not_configured" });
  });
});

describe("POST /api/admin/sms-campaigns actorEmail & provider recording", () => {
  it("records the admin's real email and active SMS provider in campaign history", async () => {
    vi.stubEnv("SMS_API_KEY", "smsir-live-key");
    mocks.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-uuid-123" });
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "sms_ir", senderNumber: "30001234" }),
    );
    mocks.userFindUnique.mockResolvedValue({ email: "owner@byte.food" });
    mocks.settingFindUnique.mockResolvedValue(null);
    mocks.settingUpsert.mockResolvedValue({});
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const request = new Request("http://localhost:3000/api/admin/sms-campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "کمپین تست ایمیل ادمین",
        audience: "custom_numbers",
        message: "بایت | پیامک تستی با ارائه‌دهنده sms_ir",
        customPhones: "09123456789",
      }),
    });

    const response = await postSmsCampaign(request);
    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      ok: boolean;
      mode: string;
      entry: { actorEmail: string; provider: string };
    };
    expect(json.ok).toBe(true);
    expect(json.mode).toBe("sms_ir");
    expect(json.entry.provider).toBe("sms_ir");
    expect(json.entry.actorEmail).toBe("owner@byte.food");
    expect(mocks.userFindUnique).toHaveBeenCalledWith({
      where: { id: "admin-uuid-123" },
      select: { email: true },
    });
  });

  it("falls back to guard.userId if admin user has no email", async () => {
    vi.stubEnv("NODE_ENV", "test");
    mocks.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-uuid-999" });
    mocks.getSmsAuthConfig.mockResolvedValue(
      smsAuthConfigSchema.parse({ provider: "dev_local" }),
    );
    mocks.userFindUnique.mockResolvedValue({ email: null });
    mocks.settingFindUnique.mockResolvedValue(null);
    mocks.settingUpsert.mockResolvedValue({});

    const request = new Request("http://localhost:3000/api/admin/sms-campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "کمپین فالبک",
        audience: "custom_numbers",
        message: "بایت | پیامک تستی فالبک",
        customPhones: "09123456789",
      }),
    });

    const response = await postSmsCampaign(request);
    expect(response.status).toBe(200);
    const json = (await response.json()) as { entry: { actorEmail: string; provider: string } };
    expect(json.entry.actorEmail).toBe("admin-uuid-999");
    expect(json.entry.provider).toBe("dev_simulated");
  });
});

describe("SMS marketing opt-out compliance", () => {
  it("queries only smsOptOut: false users and excludes opted-out users from counts and audience phones", async () => {
    mocks.userIdentityFindMany.mockResolvedValue([
      {
        providerAccountId: "+989121111111",
        user: { smsOptOut: false, partner: null, subscriptions: [{ id: "sub-1" }] },
      },
      {
        providerAccountId: "+989122222222",
        user: { smsOptOut: true, partner: { status: "approved" }, subscriptions: [] },
      },
      {
        providerAccountId: "+989123333333",
        user: { smsOptOut: false, partner: { status: "approved" }, subscriptions: [] },
      },
    ]);

    const counts = await getSmsAudienceCounts();
    expect(counts).toEqual({
      all_sms_users: 2,
      club_members: 1,
      non_members: 1,
      partners: 1,
    });
    expect(mocks.userIdentityFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider: "sms",
          user: { isActive: true, smsOptOut: false, role: { not: "admin" } },
        },
      }),
    );

    const phones = await resolveSmsAudiencePhones("all_sms_users");
    expect(phones).toEqual(["+989121111111", "+989123333333"]);
  });

  it("excludes opted-out users even from custom_numbers lists", async () => {
    mocks.userIdentityFindMany.mockResolvedValueOnce([
      { providerAccountId: "+989122222222" },
    ]);

    const phones = await resolveSmsAudiencePhones(
      "custom_numbers",
      "09121111111, 09122222222, 09123333333",
    );
    expect(phones).toEqual(["+989121111111", "+989123333333"]);
  });
});
