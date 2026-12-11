import { randomUUID } from "node:crypto";
import { accountCodeFor } from "@/lib/account-identity";
import { db } from "@/lib/db";
import { canReferToday, findReferrerByCode } from "@/lib/repositories/referrals";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { formatLocalIranPhone, normalizeIranMobile } from "@/lib/sms/phone";

const SMS_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  username: true,
  role: true,
  creatorEnabled: true,
  isActive: true,
  sessionVersion: true,
} as const;

export type SmsAccountUser = {
  id: string;
  email: string;
  name: string | null;
  username: string | null;
  role: string;
  creatorEnabled: boolean;
  isActive: boolean;
  sessionVersion: number;
};

function syntheticPhoneEmail(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `sms_${digits}@phone.byte.local`;
}

function uniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Resolves a verified Iranian mobile OTP identity to an active local User row.
 * Admin accounts are intentionally blocked from OTP sign-in (must stay password + TOTP MFA).
 */
export async function resolveSmsSignIn(input: {
  phone: string;
  name?: string | null;
  ref?: string | null;
}): Promise<SmsAccountUser | null> {
  const phone = normalizeIranMobile(input.phone);
  if (!phone) return null;

  const existing = await db.userIdentity.findUnique({
    where: { provider_providerAccountId: { provider: "sms", providerAccountId: phone } },
    select: { user: { select: SMS_USER_SELECT } },
  });

  if (existing) {
    if (!existing.user.isActive || existing.user.role === "admin") {
      return null;
    }
    return existing.user;
  }

  const config = await getSmsAuthConfig();
  if (!config.allowNewRegistration) {
    return null;
  }

  const syntheticEmail = syntheticPhoneEmail(phone);
  const existingByEmail = await db.user.findUnique({
    where: { email: syntheticEmail },
    select: SMS_USER_SELECT,
  });
  if (existingByEmail) {
    if (!existingByEmail.isActive || existingByEmail.role === "admin") {
      return null;
    }
    try {
      await db.userIdentity.create({
        data: { userId: existingByEmail.id, provider: "sms", providerAccountId: phone },
      });
      return existingByEmail;
    } catch (error) {
      if (!uniqueViolation(error)) return null;
      const raced = await db.userIdentity.findUnique({
        where: { provider_providerAccountId: { provider: "sms", providerAccountId: phone } },
        select: { user: { select: SMS_USER_SELECT } },
      });
      return raced?.user.isActive && raced.user.role !== "admin" ? raced.user : null;
    }
  }

  let referredBy: string | null = null;
  let referredAt: Date | null = null;
  if (input.ref?.trim()) {
    const referrer = await findReferrerByCode(input.ref.trim()).catch(() => null);
    if (referrer && (await canReferToday(referrer.id).catch(() => false))) {
      referredBy = referrer.id;
      referredAt = new Date();
    }
  }

  const cleanName = input.name?.trim().slice(0, 40);
  try {
    return await db.$transaction(async (tx) => {
      const id = randomUUID();
      const created = await tx.user.create({
        data: {
          id,
          email: syntheticEmail,
          name: cleanName && cleanName.length >= 2 ? cleanName : formatLocalIranPhone(phone),
          role: "user",
          accountCode: accountCodeFor({ userId: id, role: "user" }),
          emailVerifiedAt: new Date(),
          isActive: true,
          referredBy,
          referredAt,
        },
        select: SMS_USER_SELECT,
      });
      await tx.userIdentity.create({
        data: { userId: created.id, provider: "sms", providerAccountId: phone },
      });
      return created;
    });
  } catch (error) {
    if (!uniqueViolation(error)) return null;
    const raced = await db.userIdentity.findUnique({
      where: { provider_providerAccountId: { provider: "sms", providerAccountId: phone } },
      select: { user: { select: SMS_USER_SELECT } },
    });
    return raced?.user.isActive && raced.user.role !== "admin" ? raced.user : null;
  }
}
