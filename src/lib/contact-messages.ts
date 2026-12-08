import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Persistent site contact inbox stored in the Setting table under
 * `site_contact_messages_v1` (zero Prisma migration). Keeps the 250 latest
 * submissions sorted newest-first.
 */
export const CONTACT_MESSAGES_SETTING_KEY = "site_contact_messages_v1";
export const CONTACT_MESSAGES_MAX = 250;

export const CONTACT_MESSAGE_STATUSES = ["new", "read", "resolved"] as const;
export type ContactMessageStatus = (typeof CONTACT_MESSAGE_STATUSES)[number];

export const CONTACT_TOPICS = [
  "general",
  "order",
  "recipe",
  "partnership",
  "support",
] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const contactMessageStatusSchema = z.enum(CONTACT_MESSAGE_STATUSES);

export const createContactMessageSchema = z.object({
  name: z.string().trim().min(1, "name_required").max(120, "name_too_long"),
  email: z.string().trim().email("invalid_email").max(254, "email_too_long"),
  phone: z
    .string()
    .trim()
    .max(32, "phone_too_long")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  topic: z
    .string()
    .trim()
    .min(1, "topic_required")
    .max(80, "topic_too_long")
    .default("general"),
  message: z
    .string()
    .trim()
    .min(10, "message_too_short")
    .max(2000, "message_too_long"),
});

export type CreateContactMessageInput = z.input<typeof createContactMessageSchema>;

export const storedContactMessageSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  email: z.string().email().max(254),
  phone: z.string().max(32).optional(),
  topic: z.string().min(1).max(80),
  message: z.string().min(1).max(2000),
  status: contactMessageStatusSchema,
  adminNote: z.string().max(1000).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ContactMessage = z.infer<typeof storedContactMessageSchema>;

export const updateContactMessageSchema = z
  .object({
    id: z.string().trim().min(1, "id_required").max(80),
    status: contactMessageStatusSchema.optional(),
    adminNote: z.string().trim().max(1000, "note_too_long").nullable().optional(),
  })
  .refine(
    (data) => data.status !== undefined || data.adminNote !== undefined,
    { message: "nothing_to_update" },
  );

export type UpdateContactMessageInput = z.infer<typeof updateContactMessageSchema>;

export const deleteContactMessageSchema = z.object({
  id: z.string().trim().min(1, "id_required").max(80),
});

export type ContactMessageCounts = {
  all: number;
  new: number;
  read: number;
  resolved: number;
};

export function parseStoredContactMessages(raw: string | null): ContactMessage[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid: ContactMessage[] = [];
    for (const item of parsed) {
      const result = storedContactMessageSchema.safeParse(item);
      if (result.success) valid.push(result.data);
    }
    valid.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return valid.slice(0, CONTACT_MESSAGES_MAX);
  } catch {
    return [];
  }
}

export function countContactMessagesByStatus(
  messages: readonly ContactMessage[],
): ContactMessageCounts {
  let countNew = 0;
  let countRead = 0;
  let countResolved = 0;
  for (const item of messages) {
    if (item.status === "new") countNew += 1;
    else if (item.status === "read") countRead += 1;
    else if (item.status === "resolved") countResolved += 1;
  }
  return {
    all: messages.length,
    new: countNew,
    read: countRead,
    resolved: countResolved,
  };
}

async function readAllMessages(): Promise<ContactMessage[]> {
  const row = await db.setting.findUnique({
    where: { key: CONTACT_MESSAGES_SETTING_KEY },
    select: { value: true },
  });
  return parseStoredContactMessages(row?.value ?? null);
}

async function writeAllMessages(messages: ContactMessage[]): Promise<void> {
  const trimmed = messages.slice(0, CONTACT_MESSAGES_MAX);
  const value = JSON.stringify(trimmed);
  await db.setting.upsert({
    where: { key: CONTACT_MESSAGES_SETTING_KEY },
    create: { key: CONTACT_MESSAGES_SETTING_KEY, value },
    update: { value },
  });
}

export async function listContactMessages(
  filter: ContactMessageStatus | "all" = "all",
): Promise<{ messages: ContactMessage[]; counts: ContactMessageCounts }> {
  const all = await readAllMessages();
  const counts = countContactMessagesByStatus(all);
  const messages =
    filter === "all" ? all : all.filter((item) => item.status === filter);
  return { messages, counts };
}

export async function createContactMessage(
  input: CreateContactMessageInput,
): Promise<ContactMessage> {
  const data = createContactMessageSchema.parse(input);
  const now = new Date().toISOString();
  const entry: ContactMessage = {
    id: `msg_${randomUUID()}`,
    name: data.name,
    email: data.email.toLowerCase(),
    ...(data.phone ? { phone: data.phone } : {}),
    topic: data.topic,
    message: data.message,
    status: "new",
    createdAt: now,
    updatedAt: now,
  };
  const existing = await readAllMessages();
  const next = [entry, ...existing].slice(0, CONTACT_MESSAGES_MAX);
  await writeAllMessages(next);
  return entry;
}

export async function updateContactMessage(
  input: UpdateContactMessageInput,
): Promise<ContactMessage | null> {
  const parsed = updateContactMessageSchema.parse(input);
  const existing = await readAllMessages();
  const idx = existing.findIndex((item) => item.id === parsed.id);
  if (idx === -1) return null;

  const current = existing[idx];
  const nextNote =
    parsed.adminNote === undefined
      ? current.adminNote
      : parsed.adminNote === null || parsed.adminNote.length === 0
        ? undefined
        : parsed.adminNote;

  const updated: ContactMessage = {
    ...current,
    status: parsed.status ?? current.status,
    ...(nextNote !== undefined ? { adminNote: nextNote } : {}),
    updatedAt: new Date().toISOString(),
  };
  if (nextNote === undefined) {
    delete updated.adminNote;
  }

  const next = [...existing];
  next[idx] = updated;
  await writeAllMessages(next);
  return updated;
}

export async function deleteContactMessage(id: string): Promise<boolean> {
  const parsed = deleteContactMessageSchema.parse({ id });
  const existing = await readAllMessages();
  const next = existing.filter((item) => item.id !== parsed.id);
  if (next.length === existing.length) return false;
  await writeAllMessages(next);
  return true;
}
