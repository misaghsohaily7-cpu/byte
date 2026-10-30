import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearLocalEmailSink } from "@/lib/email/provider";
import { POST } from "./route";

const TOKEN = "byte-test-first-admin-setup-token";
const EMAILS = ["bw025-bootstrap-a@byte.test", "bw025-bootstrap-b@byte.test"] as const;
const USERNAMES = ["bw025_bootstrap_a", "bw025_bootstrap_b"] as const;
const previous = {
  setupToken: process.env.ADMIN_SETUP_TOKEN,
  emailTransport: process.env.BYTE_EMAIL_TRANSPORT,
  nextAuthUrl: process.env.NEXTAUTH_URL,
};

beforeAll(async () => {
  process.env.ADMIN_SETUP_TOKEN = TOKEN;
  process.env.BYTE_EMAIL_TRANSPORT = "local-sink";
  process.env.NEXTAUTH_URL = "http://localhost:3000";
  clearLocalEmailSink();
  await db.user.deleteMany({ where: { email: { in: [...EMAILS] } } });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [...EMAILS] } } });
  clearLocalEmailSink();
  if (previous.setupToken === undefined) delete process.env.ADMIN_SETUP_TOKEN;
  else process.env.ADMIN_SETUP_TOKEN = previous.setupToken;
  if (previous.emailTransport === undefined) delete process.env.BYTE_EMAIL_TRANSPORT;
  else process.env.BYTE_EMAIL_TRANSPORT = previous.emailTransport;
  if (previous.nextAuthUrl === undefined) delete process.env.NEXTAUTH_URL;
  else process.env.NEXTAUTH_URL = previous.nextAuthUrl;
});

function setupRequest(index: 0 | 1, setupToken = TOKEN) {
  return new Request("http://localhost:3000/api/admin/setup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "BYTE Test Owner",
      email: EMAILS[index],
      username: USERNAMES[index],
      password: "StrongSetupPass123",
      setupToken,
    }),
  });
}

describe("POST /api/admin/setup bootstrap protection on isolated PostgreSQL", () => {
  it("rejects an invalid setup token without creating an account", async () => {
    const response = await POST(setupRequest(0, "wrong-test-token-xxxxxxxx"));
    expect(response.status).toBe(401);
    expect(await db.user.count({ where: { email: EMAILS[0] } })).toBe(0);
  });

  it("allows at most one first administrator under concurrent requests", async () => {
    const adminsBefore = await db.user.count({ where: { role: "admin" } });
    const responses = await Promise.all([POST(setupRequest(0)), POST(setupRequest(1))]);
    const statuses = responses.map((response) => response.status).sort();
    const created = await db.user.count({ where: { email: { in: [...EMAILS] }, role: "admin" } });

    if (adminsBefore === 0) {
      expect(statuses).toEqual([201, 403]);
      expect(created).toBe(1);
    } else {
      expect(statuses).toEqual([403, 403]);
      expect(created).toBe(0);
    }
  });

  it("uses a real PostgreSQL transaction lock to serialize bootstrap contenders", async () => {
    let announceLock!: () => void;
    let releaseLock!: () => void;
    const hasLock = new Promise<void>((resolve) => { announceLock = resolve; });
    const hold = new Promise<void>((resolve) => { releaseLock = resolve; });
    const first = db.$transaction(async (tx) => {
      await tx.$queryRaw`WITH bootstrap_lock AS (
        SELECT pg_advisory_xact_lock(1112884293, 1096041801)
      ) SELECT 1 AS locked FROM bootstrap_lock`;
      announceLock();
      await hold;
    });
    await hasLock;

    let secondAcquired = false;
    const second = db.$transaction(async (tx) => {
      await tx.$queryRaw`WITH bootstrap_lock AS (
        SELECT pg_advisory_xact_lock(1112884293, 1096041801)
      ) SELECT 1 AS locked FROM bootstrap_lock`;
      secondAcquired = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(secondAcquired).toBe(false);
    releaseLock();
    await Promise.all([first, second]);
    expect(secondAcquired).toBe(true);
  });
});
