import { createHash, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/lib/db";
import { authEmailLink, sendTransactionalEmail } from "@/lib/email/provider";
import { nextAuthSecret } from "@/lib/repositories/users";

const VERIFY_TTL_MIN = 60;

function hashJti(jti: string): string {
  return createHash("sha256").update(jti).digest("hex");
}

export type VerificationDelivery = { ok: true; localLink?: string } | { ok: false; reason: "verified" | "unavailable" };

export async function requestEmailVerification(userId: string, email: string): Promise<VerificationDelivery> {
  const jti = randomUUID();
  const token = await new SignJWT({ purpose: "email-verification", jti })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${VERIFY_TTL_MIN}m`)
    .sign(nextAuthSecret());
  const hashedJti = hashJti(jti);
  const saved = await db.user.updateMany({
    where: { id: userId, emailVerifiedAt: null },
    data: { emailVerificationJti: hashedJti, emailVerificationExpires: new Date(Date.now() + VERIFY_TTL_MIN * 60_000) },
  });
  if (saved.count !== 1) return { ok: false, reason: "verified" };

  try {
    const link = authEmailLink("/verify-email", token);
    const transport = await sendTransactionalEmail({
      to: email,
      subject: "تأیید ایمیل BYTE / Verify your BYTE email",
      text: `برای تأیید نشانی ایمیل، این لینک را باز کنید و تأیید را بزنید (اعتبار ۶۰ دقیقه):\n${link}\n\nOpen this link and confirm your email (valid for 60 minutes):\n${link}`,
      purpose: "verify-email",
    });
    return { ok: true, ...(transport === "local-sink" ? { localLink: link } : {}) };
  } catch {
    await db.user.updateMany({ where: { id: userId, emailVerificationJti: hashedJti }, data: { emailVerificationJti: null, emailVerificationExpires: null } });
    return { ok: false, reason: "unavailable" };
  }
}

export async function verifyEmail(token: string): Promise<boolean> {
  let userId: string;
  let jti: string;
  try {
    const verified = await jwtVerify(token, nextAuthSecret(), { algorithms: ["HS256"] });
    if (verified.payload.purpose !== "email-verification" || !verified.payload.sub) return false;
    userId = verified.payload.sub;
    jti = String(verified.payload.jti ?? "");
  } catch {
    return false;
  }
  if (!jti) return false;

  const result = await db.user.updateMany({
    where: {
      id: userId,
      emailVerifiedAt: null,
      emailVerificationJti: hashJti(jti),
      emailVerificationExpires: { gt: new Date() },
    },
    data: {
      emailVerifiedAt: new Date(),
      emailVerificationJti: null,
      emailVerificationExpires: null,
    },
  });
  return result.count === 1;
}
