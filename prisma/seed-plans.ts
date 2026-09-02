/**
 * BYTE — R5b Phase 1: seed the BYTE CLUB plan catalog (3 placeholders).
 *
 * Idempotent upsert by slug (natural key) — safe to re-run any time;
 * owner edits prices/features later via DB or a future admin UI.
 * Prices are PLACEHOLDERS in IRR — the owner tunes them when a real
 * gateway lands (R5b: mock provider only).
 *
 * Run: bun run db:seed-plans
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: ["error"] });

const PLANS = [
  {
    slug: "monthly",
    nameFa: "بایت کلاب — ماهانه",
    nameEn: "BYTE CLUB — Monthly",
    priceAmount: 290000,
    currency: "IRR",
    interval: "monthly",
    featuresFa: [
      "باز شدن همه محتواهای PRO",
      "نکته‌های حرفه‌ای هر رسپی",
      "حمایت مستقیم از تیم بایت",
    ],
    featuresEn: [
      "Unlock every PRO recipe and note",
      "Pro baker notes on each formula",
      "Direct support for Team BYTE",
    ],
  },
  {
    slug: "yearly",
    nameFa: "بایت کلاب — سالانه",
    nameEn: "BYTE CLUB — Yearly",
    priceAmount: 2900000,
    currency: "IRR",
    interval: "yearly",
    featuresFa: [
      "همه امکانات طرح ماهانه",
      "دو ماه رایگان نسبت به پرداخت ماهانه",
      "دسترسی زودتر به آزمایش‌های جدید",
    ],
    featuresEn: [
      "Everything in Monthly",
      "Two months free vs monthly billing",
      "Early access to new experiments",
    ],
  },
  {
    slug: "lifetime",
    nameFa: "بایت کلاب — مادام‌العمر",
    nameEn: "BYTE CLUB — Lifetime",
    priceAmount: 9900000,
    currency: "IRR",
    interval: "lifetime",
    featuresFa: [
      "همه امکانات طرح سالانه",
      "یک بار پرداخت — برای همیشه",
      "نشان ویژه در پروفایل شما",
    ],
    featuresEn: [
      "Everything in Yearly",
      "One payment — forever",
      "A special badge on your profile",
    ],
  },
] as const;

async function main() {
  for (const p of PLANS) {
    const row = await db.membershipPlan.upsert({
      where: { slug: p.slug },
      create: { ...p, isActive: true },
      update: {
        nameFa: p.nameFa,
        nameEn: p.nameEn,
        priceAmount: p.priceAmount,
        currency: p.currency,
        interval: p.interval,
        featuresFa: p.featuresFa,
        featuresEn: p.featuresEn,
        isActive: true,
      },
    });
    console.log(
      `seeded ${row.slug.padEnd(9)} ${row.nameEn.padEnd(26)} ${String(row.priceAmount).padStart(8)} ${row.currency} ${row.interval} active=${row.isActive}`,
    );
  }
  const total = await db.membershipPlan.count();
  console.log(`plans in catalog: ${total}`);
}

main()
  .catch((e) => {
    console.error("seed-plans FAILED:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
