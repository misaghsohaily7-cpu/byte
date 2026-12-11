import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  upsert: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  rateLimit: vi.fn(() => true),
  compare: vi.fn(() => Promise.resolve(true)),
  adminSessionCreate: vi.fn(async ({ data }: { data: { id: string } }) => ({ id: data.id })),
  resolveGoogleSignIn: vi.fn(),
  getGoogleIdentityUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: { user: { upsert: harness.upsert, create: harness.create, findUnique: harness.findUnique }, adminSession: { create: harness.adminSessionCreate } } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: harness.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((harness.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/repositories/google-accounts", () => ({
  resolveGoogleSignIn: harness.resolveGoogleSignIn,
  getGoogleIdentityUser: harness.getGoogleIdentityUser,
}));
vi.mock("bcryptjs", () => ({ compare: harness.compare }));
vi.mock("next-auth/providers/credentials", () => ({ default: (config: object) => ({ id: "credentials", ...config }) }));
vi.mock("next-auth/providers/google", () => ({ default: () => ({ id: "google" }) }));

import { authOptions } from "./auth";

const callbacks = authOptions.callbacks!;
const credentialProvider = authOptions.providers.find((provider) => provider.id === "credentials") as unknown as {
  authorize: (credentials: Record<string, string>, request: unknown) => Promise<unknown>;
};
const googleUser = { id: "google-subject", email: "  Creator@Example.com ", name: "Creator", image: "https://img.example/avatar.png" };

describe("optional Google authentication", () => {
  beforeEach(() => {
    harness.upsert.mockReset();
    harness.create.mockReset();
    harness.findUnique.mockReset();
    harness.rateLimit.mockReset().mockReturnValue(true);
    harness.compare.mockReset().mockResolvedValue(true);
    harness.adminSessionCreate.mockClear();
    harness.resolveGoogleSignIn.mockReset();
    harness.getGoogleIdentityUser.mockReset();
  });

  it("resolves a verified Google identity through the explicit account repository", async () => {
    harness.resolveGoogleSignIn.mockResolvedValue({ id: "local-1", role: "user", isActive: true, sessionVersion: 0 });
    const result = await callbacks.signIn!({
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
      profile: { email_verified: true },
    } as never);

    expect(result).toBe(true);
    expect(harness.resolveGoogleSignIn).toHaveBeenCalledWith({ providerAccountId: "google-subject", email: "creator@example.com", name: "Creator", avatar: "https://img.example/avatar.png" });
  });

  it("requires a public username for a Google-authenticated user without one", async () => {
    harness.getGoogleIdentityUser.mockResolvedValue({ id: "local-1", role: "user", isActive: true, sessionVersion: 0, username: null, emailVerifiedAt: new Date() });
    const token = await callbacks.jwt!({
      token: {},
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
    } as never);
    expect(token.usernameRequired).toBe(true);
    expect(token.username).toBeNull();
  });

  it("rejects unverified email and deactivated local accounts", async () => {
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: false },
    } as never)).resolves.toBe(false);
    expect(harness.resolveGoogleSignIn).not.toHaveBeenCalled();

    harness.resolveGoogleSignIn.mockResolvedValueOnce(null);
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
  });

  it("fails closed when a password account has no explicit link intent", async () => {
    harness.resolveGoogleSignIn.mockResolvedValue(null);
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
    expect(harness.resolveGoogleSignIn).toHaveBeenCalledOnce();
  });

  it("fails closed if a password signup wins the email race during Google account creation", async () => {
    harness.resolveGoogleSignIn.mockResolvedValue(null);
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
  });

  it("puts the local database identity and current role into the Google JWT", async () => {
    harness.getGoogleIdentityUser.mockResolvedValue({ id: "local-1", role: "editor", creatorEnabled: false, isActive: true, sessionVersion: 9, username: "bread_editor", emailVerifiedAt: new Date() });
    const token = await callbacks.jwt!({
      token: {},
      user: googleUser,
      account: { provider: "google", providerAccountId: "google-subject" },
    } as never);

    expect(harness.getGoogleIdentityUser).toHaveBeenCalledWith("google-subject");
    expect(token).toMatchObject({ id: "local-1", role: "editor", sver: 9, username: "bread_editor", usernameRequired: false });
  });

  it("keeps credentials sign-in identity unchanged", async () => {
    const token = await callbacks.jwt!({
      token: {},
      user: { id: "local-admin", role: "admin", sessionVersion: 3, username: "byte_admin" },
      account: { provider: "credentials" },
    } as never);
    expect(token).toMatchObject({ id: "local-admin", role: "admin", sver: 3, username: "byte_admin", usernameRequired: false });
    expect(harness.findUnique).not.toHaveBeenCalled();
  });

  it("accepts username credentials with normalized input for every role", async () => {
    harness.findUnique.mockResolvedValue({
      id: "local-admin", email: "owner@example.com", username: "byte_admin", name: "Owner",
      role: "admin", sessionVersion: 2, isActive: true, passwordHash: "hash", emailVerifiedAt: new Date(),
    });
    const result = await credentialProvider.authorize({ identifier: "  BYTE_ADMIN  ", password: "secret" }, {
      headers: { "x-forwarded-for": "127.0.0.1" },
    });
    expect(harness.findUnique).toHaveBeenCalledWith({ where: { username: "byte_admin" } });
    expect(result).toMatchObject({ id: "local-admin", role: "admin", username: "byte_admin" });
    expect(result).toMatchObject({ adminSessionId: expect.any(String) });
    expect(harness.adminSessionCreate).toHaveBeenCalledOnce();
  });

  it("keeps email sign-in available for legacy accounts without usernames", async () => {
    harness.findUnique.mockResolvedValue({
      id: "legacy-user", email: "legacy@example.com", username: null, name: "Legacy",
      role: "user", sessionVersion: 0, isActive: true, passwordHash: "hash", emailVerifiedAt: new Date(),
    });
    const result = await credentialProvider.authorize({ identifier: " LEGACY@EXAMPLE.COM ", password: "secret" }, {
      headers: { "x-forwarded-for": "127.0.0.1" },
    });
    expect(harness.findUnique).toHaveBeenCalledWith({ where: { email: "legacy@example.com" } });
    expect(result).toMatchObject({ id: "legacy-user", username: null, role: "user" });
  });

  it("rejects a correct password until the account email is verified", async () => {
    harness.findUnique.mockResolvedValue({
      id: "unverified-user", email: "pending@example.com", username: "pending_user", name: "Pending",
      role: "user", sessionVersion: 0, isActive: true, passwordHash: "hash", emailVerifiedAt: null,
    });
    await expect(credentialProvider.authorize({ identifier: "pending_user", password: "secret" }, { headers: {} })).resolves.toBeNull();
  });
});
