import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  value: null as string | null,
}));

vi.mock("@/lib/db", () => ({
  db: {
    setting: {
      findUnique: vi.fn(async () => (store.value === null ? null : { value: store.value })),
      upsert: vi.fn(async ({ create, update }: { create: { value: string }; update: { value: string } }) => {
        store.value = update?.value ?? create.value;
        return { key: "site_contact_messages_v1", value: store.value };
      }),
    },
  },
}));

import {
  CONTACT_MESSAGES_MAX,
  countContactMessagesByStatus,
  createContactMessage,
  createContactMessageSchema,
  deleteContactMessage,
  listContactMessages,
  parseStoredContactMessages,
  updateContactMessage,
  updateContactMessageSchema,
  type ContactMessage,
} from "./contact-messages";

describe("contact-messages schema & repo", () => {
  beforeEach(() => {
    store.value = null;
  });

  it("validates contact submissions and normalizes optional phone & default topic", () => {
    const parsed = createContactMessageSchema.parse({
      name: "  سارا رضایی  ",
      email: " Sara@Example.COM ",
      phone: "   ",
      message: "سلام، دربارهٔ سفارش آرد نانوایی سؤال دارم.",
    });
    expect(parsed.name).toBe("سارا رضایی");
    expect(parsed.email).toBe("Sara@Example.COM");
    expect(parsed.phone).toBeUndefined();
    expect(parsed.topic).toBe("general");
  });

  it("rejects short messages, invalid emails, and empty updates", () => {
    expect(
      createContactMessageSchema.safeParse({
        name: "Ali",
        email: "not-an-email",
        message: "short",
      }).success,
    ).toBe(false);

    expect(
      updateContactMessageSchema.safeParse({
        id: "msg_1",
      }).success,
    ).toBe(false);
  });

  it("handles corrupt JSON and caps parsed records to CONTACT_MESSAGES_MAX sorted newest-first", () => {
    expect(parseStoredContactMessages(null)).toEqual([]);
    expect(parseStoredContactMessages("{bad json")).toEqual([]);
    expect(parseStoredContactMessages('{"not":"array"}')).toEqual([]);

    const now = Date.now();
    const rawItems: unknown[] = [
      { invalid: true },
      ...Array.from({ length: CONTACT_MESSAGES_MAX + 10 }, (_, idx): ContactMessage => {
        const ts = new Date(now + idx * 1000).toISOString();
        return {
          id: `msg_${idx}`,
          name: `User ${idx}`,
          email: `u${idx}@example.com`,
          topic: "general",
          message: "Hello from BYTE contact inbox test!",
          status: idx % 3 === 0 ? "new" : idx % 3 === 1 ? "read" : "resolved",
          createdAt: ts,
          updatedAt: ts,
        };
      }),
    ];

    const parsed = parseStoredContactMessages(JSON.stringify(rawItems));
    expect(parsed).toHaveLength(CONTACT_MESSAGES_MAX);
    expect(parsed[0].id).toBe(`msg_${CONTACT_MESSAGES_MAX + 9}`);
    expect(parsed[parsed.length - 1].id).toBe("msg_10");
  });

  it("creates, lists with status filtering, updates status & adminNote, and deletes messages", async () => {
    const first = await createContactMessage({
      name: "مریم",
      email: "Maryam@Example.com",
      phone: "09120001122",
      topic: "order",
      message: "سلام، می‌خواستم وضعیت ارسال سفارش را بپرسم.",
    });

    expect(first.id).toMatch(/^msg_/);
    expect(first.email).toBe("maryam@example.com");
    expect(first.phone).toBe("09120001122");
    expect(first.status).toBe("new");

    const second = await createContactMessage({
      name: "Reza",
      email: "reza@example.com",
      topic: "recipe",
      message: "Great sourdough hydration calculator, quick question!",
    });

    const initialList = await listContactMessages("all");
    expect(initialList.messages).toHaveLength(2);
    expect(initialList.counts).toEqual({ all: 2, new: 2, read: 0, resolved: 0 });

    const updated = await updateContactMessage({
      id: first.id,
      status: "read",
      adminNote: "پاسخ از طریق ایمیل ارسال شد",
    });
    expect(updated?.status).toBe("read");
    expect(updated?.adminNote).toBe("پاسخ از طریق ایمیل ارسال شد");

    const readOnly = await listContactMessages("read");
    expect(readOnly.messages).toHaveLength(1);
    expect(readOnly.messages[0].id).toBe(first.id);
    expect(readOnly.counts).toEqual({ all: 2, new: 1, read: 1, resolved: 0 });

    const resolved = await updateContactMessage({
      id: first.id,
      status: "resolved",
      adminNote: null,
    });
    expect(resolved?.status).toBe("resolved");
    expect(resolved?.adminNote).toBeUndefined();

    expect(await updateContactMessage({ id: "missing", status: "read" })).toBeNull();

    expect(await deleteContactMessage("missing")).toBe(false);
    expect(await deleteContactMessage(second.id)).toBe(true);

    const finalList = await listContactMessages("all");
    expect(finalList.messages).toHaveLength(1);
    expect(finalList.messages[0].id).toBe(first.id);
    expect(countContactMessagesByStatus(finalList.messages)).toEqual({
      all: 1,
      new: 0,
      read: 0,
      resolved: 1,
    });
  });

  it("retains at most 250 latest messages when creating beyond the cap", async () => {
    const baseTime = Date.now() - 10_000_000;
    const seeded: ContactMessage[] = Array.from({ length: CONTACT_MESSAGES_MAX }, (_, idx) => {
      const ts = new Date(baseTime + idx * 1000).toISOString();
      return {
        id: `seed_${idx}`,
        name: `Seed ${idx}`,
        email: `seed${idx}@example.com`,
        topic: "general",
        message: "Seeded contact message body for cap check.",
        status: "read",
        createdAt: ts,
        updatedAt: ts,
      };
    });
    store.value = JSON.stringify(seeded);

    const created = await createContactMessage({
      name: "Newest User",
      email: "newest@example.com",
      topic: "support",
      message: "Brand new message that pushes out the oldest seeded record.",
    });

    const { messages } = await listContactMessages("all");
    expect(messages).toHaveLength(CONTACT_MESSAGES_MAX);
    expect(messages[0].id).toBe(created.id);
    expect(messages.some((m) => m.id === "seed_0")).toBe(false);
  });
});
