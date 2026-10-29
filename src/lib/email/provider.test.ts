import { afterEach, describe, expect, it, vi } from "vitest";
import { authEmailLink, clearLocalEmailSink, emailBaseUrl, emailTransport, readLocalEmailSink, sendTransactionalEmail } from "./provider";

afterEach(() => {
  clearLocalEmailSink();
  vi.unstubAllEnvs();
});

describe("transactional email provider", () => {
  it("routes non-production mail to an in-memory sink without printing credentials", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "sink");
    await expect(sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" })).resolves.toBe("local-sink");
    expect(readLocalEmailSink()).toHaveLength(1);
    expect(readLocalEmailSink()[0]).toMatchObject({ to: "member@example.test", purpose: "verify-email" });
  });

  it("fails closed in production when delivery credentials are absent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BYTE_EMAIL_TRANSPORT", "");
    await expect(sendTransactionalEmail({ to: "member@example.test", subject: "Verify", text: "click", purpose: "verify-email" })).rejects.toThrow("not configured");
    expect(emailTransport()).toBeNull();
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
