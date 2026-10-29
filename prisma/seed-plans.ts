/** BYTE Club launch catalog — amounts are stored as Toman (IRT). */
import { PrismaClient } from "@prisma/client";
import { assertDatabaseWriteTarget } from "./db-write-safety.mjs";

assertDatabaseWriteTarget();

const db = new PrismaClient({ log: ["error"] });

const CLUB_FA = [
  "آموزش‌های عمیق‌تر در شش دنیای بایت",
  "روایت‌های ویژه، جایگزینی مواد و راهنمای عیب‌یابیِ آزموده",
  "ابزارهای پایه و ذخیرهٔ فرمول‌ها؛ دستورهای اصلی رایگان می‌مانند",
];
const CLUB_EN = [
  "Deeper learning guides across BYTE's six worlds",
  "Selected variations, tested ingredient substitutions and troubleshooting",
  "Core tools and saved formulas; core recipes stay free",
];
const PRO_FA = [
  "همهٔ امکانات بایت‌کلاب",
  "پرونده‌های مرحله‌به‌مرحلهٔ تولید: مقدار مواد، زمان و دما، نقاط کنترل و معیار کیفیت",
  "مقایسهٔ حداکثر ۳ سناریو و محاسبهٔ هزینهٔ مواد هر بچ و هر واحد، با قیمت‌های واردشدهٔ خودتان",
  "ذخیره و ویرایش پروژه‌ها و گرفتن خروجی CSV یا چاپ/PDF",
];
const PRO_EN = [
  "Everything in BYTE Club",
  "Step-by-step production dossiers: ingredient amounts, time and temperature, checkpoints and quality criteria",
  "Compare up to 3 scenarios and calculate ingredient cost per batch and unit using prices you enter",
  "Save and edit projects, then export CSV or print to PDF",
];

const PLANS = [
  { slug: "club-monthly", nameFa: "بایت‌کلاب · ۳۰ روزه", nameEn: "BYTE Club · 30 days", priceAmount: 149_000, interval: "monthly", accessLevel: "club", isActive: true, featuresFa: CLUB_FA, featuresEn: CLUB_EN },
  { slug: "club-yearly", nameFa: "بایت‌کلاب · ۳۶۵ روزه", nameEn: "BYTE Club · 365 days", priceAmount: 1_490_000, interval: "yearly", accessLevel: "club", isActive: true, featuresFa: CLUB_FA, featuresEn: CLUB_EN },
  { slug: "pro-monthly", nameFa: "بایت حرفه‌ای · ۳۰ روزه", nameEn: "BYTE Pro · 30 days", priceAmount: 399_000, interval: "monthly", accessLevel: "pro", isActive: false, featuresFa: PRO_FA, featuresEn: PRO_EN },
  { slug: "pro-yearly", nameFa: "بایت حرفه‌ای · ۳۶۵ روزه", nameEn: "BYTE Pro · 365 days", priceAmount: 3_990_000, interval: "yearly", accessLevel: "pro", isActive: false, featuresFa: PRO_FA, featuresEn: PRO_EN },
] as const;

async function main() {
  // Existing memberships and receipts remain attached to the old rows, but those placeholders stop selling.
  await db.membershipPlan.updateMany({
    where: { slug: { in: ["monthly", "yearly", "lifetime"] } },
    data: { isActive: false, accessLevel: "club" },
  });

  for (const plan of PLANS) {
    const row = await db.membershipPlan.upsert({
      where: { slug: plan.slug },
      create: { ...plan, currency: "IRT" },
      // Preserve price and sale state if an administrator has already changed them.
      update: {
        nameFa: plan.nameFa,
        nameEn: plan.nameEn,
        currency: "IRT",
        interval: plan.interval,
        accessLevel: plan.accessLevel,
        featuresFa: plan.featuresFa,
        featuresEn: plan.featuresEn,
      },
    });
    console.log(`${row.slug}: ${row.priceAmount.toLocaleString("en-US")} Toman · ${row.isActive ? "listed" : "disabled"}`);
  }
  console.log(`plans in catalog: ${await db.membershipPlan.count()}`);
}

main()
  .catch((error) => {
    console.error("seed-plans FAILED:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
