import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  upsert: vi.fn(),
  findUnique: vi.fn(),
  rateLimit: vi.fn(() => true),
}));

vi.mock("@/lib/db", () => ({ db: { user: { upsert: harness.upsert, findUnique: harness.findUnique } } }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: harness.rateLimit }));
vi.mock("bcryptjs", () => ({ compare: vi.fn() }));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({ id: "credentials" }) }));
vi.mock("next-auth/providers/google", () => ({ default: () => ({ id: "google" }) }));

import { authOptions } from "./auth";

const callbacks = authOptions.callbacks!;
const googleUser = { id: "google-subject", email: "  Creator@Example.com ", name: "Creator", image: "https://img.example/avatar.png" };

describe("optional Google authentication", () => {
  beforeEach(() => {
    harness.upsert.mockReset();
    harness.findUnique.mockReset();
    harness.rateLimit.mockReset().mockReturnValue(true);
  });

  it("creates only a default user account for a verified Google email", async () => {
    harness.upsert.mockResolvedValue({ id: "local-1", role: "user", isActive: true, sessionVersion: 0 });
    const result = await callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never);

    expect(result).toBe(true);
    expect(harness.upsert).toHaveBeenCalledWith({
      where: { email: "creator@example.com" },
      update: {},
      create: {
        email: "creator@example.com",
        name: "Creator",
        avatar: "https://img.example/avatar.png",
        role: "user",
      },
      select: { id: true, role: true, isActive: true, sessionVersion: true },
    });
  });

  it("rejects unverified email and deactivated local accounts", async () => {
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: false },
    } as never)).resolves.toBe(false);
    expect(harness.upsert).not.toHaveBeenCalled();

    harness.upsert.mockResolvedValue({ id: "local-1", role: "user", isActive: false, sessionVersion: 0 });
    await expect(callbacks.signIn!({
      user: googleUser,
      account: { provider: "google" },
      profile: { email_verified: true },
    } as never)).resolves.toBe(false);
  });

  it("puts the local database identity and current role into the Google JWT", async () => {
    harness.findUnique.mockResolvedValue({ id: "local-1", role: "editor", isActive: true, sessionVersion: 9 });
    const token = await callbacks.jwt!({
      token: {},
      user: googleUser,
      account: { provider: "google" },
    } as never);

    expect(harness.findUnique).toHaveBeenCalledWith({
      where: { email: "creator@example.com" },
      select: { id: true, role: true, isActive: true, sessionVersion: true },
    });
    expect(token).toMatchObject({ id: "local-1", role: "editor", sver: 9 });
  });

  it("keeps credentials sign-in identity unchanged", async () => {
    const token = await callbacks.jwt!({
      token: {},
      user: { id: "local-admin", role: "admin", sessionVersion: 3 },
      account: { provider: "credentials" },
    } as never);
    expect(token).toMatchObject({ id: "local-admin", role: "admin", sver: 3 });
    expect(harness.findUnique).not.toHaveBeenCalled();
  });
});
