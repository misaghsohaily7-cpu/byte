import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  upsert: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  rateLimit: vi.fn(() => true),
  compare: vi.fn(() => Promise.resolve(true)),
}));

vi.mock("@/lib/db", () => ({ db: { user: { upsert: harness.upsert, create: harness.create, findUnique: harness.findUnique } } }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: harness.rateLimit }));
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
  });

  it("creates only a default user account for a verified Google email", async () => {
    harness.findUnique.mockResolvedValueOnce(null);
    harness.create.mockResolvedValue({ id: "local-1", role: "user", isActive: true, sessionVersion: 0, passwordHash: null });
    const result = await callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never);

    expect(result).toBe(true);
    expect(harness.create).toHaveBeenCalledWith({
      data: {
        email: "creator@example.com",
        name: "Creator",
        avatar: "https://img.example/avatar.png",
        role: "user",
      },
      select: { id: true, role: true, creatorEnabled: true, isActive: true, sessionVersion: true, username: true, passwordHash: true },
    });
  });

  it("requires a public username for a Google-authenticated user without one", async () => {
    harness.findUnique.mockResolvedValue({ id: "local-1", role: "user", isActive: true, sessionVersion: 0, username: null });
    const token = await callbacks.jwt!({
      token: {},
      user: googleUser,
      account: { provider: "google" },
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
    expect(harness.create).not.toHaveBeenCalled();

    harness.findUnique.mockResolvedValueOnce({ id: "local-1", role: "user", isActive: false, sessionVersion: 0, passwordHash: null });
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
  });

  it("does not link a verified Google email to an existing password account", async () => {
    harness.findUnique.mockResolvedValue({ id: "local-password", role: "user", isActive: true, passwordHash: "bcrypt-hash" });
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
    expect(harness.create).not.toHaveBeenCalled();
  });

  it("fails closed if a password signup wins the email race during Google account creation", async () => {
    harness.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "local-password", role: "user", isActive: true, passwordHash: "bcrypt-hash" });
    harness.create.mockRejectedValue({ code: "P2002" });
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
  });

  it("puts the local database identity and current role into the Google JWT", async () => {
    harness.findUnique.mockResolvedValue({ id: "local-1", role: "editor", isActive: true, sessionVersion: 9, username: "bread_editor" });
    const token = await callbacks.jwt!({
      token: {},
      user: googleUser,
      account: { provider: "google" },
    } as never);

    expect(harness.findUnique).toHaveBeenCalledWith({
      where: { email: "creator@example.com" },
      select: { id: true, role: true, creatorEnabled: true, isActive: true, sessionVersion: true, username: true, passwordHash: true },
    });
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
      role: "admin", sessionVersion: 2, isActive: true, passwordHash: "hash",
    });
    const result = await credentialProvider.authorize({ identifier: "  BYTE_ADMIN  ", password: "secret" }, {
      headers: { "x-forwarded-for": "127.0.0.1" },
    });
    expect(harness.findUnique).toHaveBeenCalledWith({ where: { username: "byte_admin" } });
    expect(result).toMatchObject({ id: "local-admin", role: "admin", username: "byte_admin" });
  });

  it("keeps email sign-in available for legacy accounts without usernames", async () => {
    harness.findUnique.mockResolvedValue({
      id: "legacy-user", email: "legacy@example.com", username: null, name: "Legacy",
      role: "user", sessionVersion: 0, isActive: true, passwordHash: "hash",
    });
    const result = await credentialProvider.authorize({ identifier: " LEGACY@EXAMPLE.COM ", password: "secret" }, {
      headers: { "x-forwarded-for": "127.0.0.1" },
    });
    expect(harness.findUnique).toHaveBeenCalledWith({ where: { email: "legacy@example.com" } });
    expect(result).toMatchObject({ id: "legacy-user", username: null, role: "user" });
  });
});
