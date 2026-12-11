import { afterEach, describe, expect, it, vi } from "vitest";
import { authEmailLink, clearLocalEmailSink, emailBaseUrl, emailTransport, readLocalEmailSink, sendTransactionalEmail } from "./provider";

afterEach(() => {
  clearLocalEmailSink();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("transactional email provider", () => {
  it("routes non-production mail to an in-memory sink without printing credentials", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "sink");
    await expect(sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" })).resolves.toBe("local-sink");
    expect(readLocalEmailSink()).toHaveLength(1);
    expect(readLocalEmailSink()[0]).toMatchObject({ to: "member@example.test", purpose: "verify-email" });
  });

  it("routes console transport to local-sink in dev/test and fails closed in production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "console");
    expect(emailTransport()).toBe("local-sink");
    await expect(sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" })).resolves.toBe("local-sink");

    vi.stubEnv("NODE_ENV", "production");
    expect(emailTransport()).toBeNull();
  });

  it("fails closed in production when delivery credentials are absent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "");
    await expect(sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" })).rejects.toThrow("not configured");
    expect(emailTransport()).toBeNull();
  });

  it("supports resend transport via HTTPS fetch with Bearer auth and configurable from address", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(emailTransport()).toBeNull();
    await expect(
      sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" }),
    ).rejects.toThrow("not configured");

    vi.stubEnv("RESEND_API_KEY", "re_live_secret_key");
    vi.stubEnv("BYTE_EMAIL_FROM", "BYTE Kitchen <mail@byte.food>");
    expect(emailTransport()).toBe("resend");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "email_123" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      sendTransactionalEmail({
        to: "member@example.test",
        subject: "Verify your BYTE email",
        text: "Open link",
        purpose: "verify-email",
      }),
    ).resolves.toBe("resend");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "content-type": "application/json",
      authorization: "Bearer re_live_secret_key",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init.body))).toEqual({
      from: "BYTE Kitchen <mail@byte.food>",
      to: ["member@example.test"],
      subject: "Verify your BYTE email",
      text: "Open link",
      tags: [{ name: "purpose", value: "verify-email" }],
    });
  });

  it("uses default BYTE sender and surfaces non-2xx errors for resend transport", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("BYTE_EMAIL_FROM", "");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response("rate limited", { status: 429 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      sendTransactionalEmail({
        to: "member@example.test",
        subject: "Reset",
        text: "reset link",
        purpose: "password-reset",
      }),
    ).rejects.toThrow("429");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body)).from).toBe("BYTE <no-reply@byte.food>");
  });

  it("requires an HTTPS configured origin for production links", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXTAUTH_URL", "http://byte.food");
    expect(() => emailBaseUrl()).toThrow("HTTPS origin");
  });

  it("uses the configured canonical origin and safely encodes tokens", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("NEXTAUTH_URL", "https://byte.food/subpath");
    expect(authEmailLink("/verify-email", "a/b?c")).toBe("https://byte.food/verify-email?token=a%2Fb%3Fc");
  });
});
