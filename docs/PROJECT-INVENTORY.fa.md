# فهرست مرکزی فایل‌ها و داده‌های BYTE

آخرین بازبینی: ۳۰ اکتبر ۲۰۲۶

این سند مشخص می‌کند هر بخش از مخزن چه نقشی دارد، منبع اصلی داده کجاست، کدام فایل‌ها محلی یا تولیدشده‌اند و دیتابیس توسعه و تست چگونه کار می‌کنند. این فهرست اسرار اتصال یا اطلاعات حساب‌ها را نگه نمی‌دارد.

## وضعیت عملیاتی فعلی

- سایت توسعه به Neon متصل است؛ Docker Compose، کانتینر PostgreSQL و volume دیگر بخشی از مسیر اجرایی Byte نیستند.
- پروژهٔ Neon تست موجود، کپی قبلی سایت را در دیتابیس `neondb` نگه می‌دارد و دست‌نخورده می‌ماند. آزمون‌ها به دیتابیس خالی و جداگانهٔ `byte_test` وصل می‌شوند.
- `pnpm db:test:prepare` فقط دیتابیس `byte_test` را می‌سازد اگر لازم باشد و migrationهای مخزن را با `migrate deploy` اعمال می‌کند. محافظ تست، هاست/نقش/نام دیتابیس را با URLهای allowlistشدهٔ Neon مقایسه می‌کند.
- فایل‌های `.env.local`, `.env.neon.local` و `.env.test.local` محلی و در Git نادیده گرفته می‌شوند. مقادیرشان را در گزارش یا commit قرار ندهید.
- آخرین شمارش دیتابیس منبع محلی در گزارش مهاجرت ثبت شده است؛ شمارش‌های تاریخی موجود در این فایل، وضعیت فعلی Neon را نشان نمی‌دهند.
- `backups/` محلی و خارج از Git می‌ماند. backup جدید شامل snapshot دادهٔ JSON و SQL است؛ restore proof فقط replay داده و برابری شمار ردیف‌ها را بررسی می‌کند، نه restore کامل DDL، نقش‌ها، رسانه یا پروژهٔ provider.

## نقشهٔ کد و دارایی‌ها

| مسیر | نقش | وضعیت نگهداری |
| --- | --- | --- |
| `src/app/` | مسیرهای Next.js، صفحه‌های عمومی، APIها، احراز هویت و پنل‌های admin، creator و partner | کد اجرایی |
| `src/components/` | اجزای مشترک رابط، layout، ابزارها، رسپی، ادیتور و پنل‌ها | کد اجرایی و تست کامپوننت |
| `src/lib/` | قواعد دامنه، repositoryها، محاسبات، دسترسی، اعتبارسنجی، SEO و سرویس‌های سرور | منطق اصلی برنامه |
| `src/data/index.ts` و `src/data/client.tsx` | ساخت و مصرف snapshot محتوای برنامه | لایهٔ اتصال و نمایش؛ محتوای اصلی از PostgreSQL می‌آید |
| `src/data/ui.json` | متن‌های رابط فارسی و انگلیسی | منبع ثابت رابط در زمان اجرا |
| `src/data/recipes.json` و `src/data/articles.json` | دادهٔ نمونه برای تست‌های health-scope | fixture تست؛ منبع محتوای زنده نیست |
| `src/hooks/`, `src/screens/`, `src/types/` | hookها، ترکیب صفحه‌ها و قراردادهای تایپی | بخشی از کد برنامه؛ ارجاع و import هر فایل با جست‌وجوی کد سنجیده شود |
| `public/` | تصویر، فونت، نشان‌ها و دیگر فایل‌های ایستا | دارایی‌های قابل‌ارائه به مرورگر؛ `public/uploads/` محلی/کاربرساخته نگه داشته می‌شود |
| `prisma/schema.prisma` | مدل و قرارداد پایگاه داده | مرجع schema |
| `prisma/migrations/` | تغییرات نسخه‌دار schema | همراه کد نگهداری شود؛ ترتیب تاریخی مهم است |
| `prisma/data/registry-p1.json` تا `registry-p5.json` | ورودی seed رجیستری مواد | دادهٔ curated؛ تست seed نیز آن‌ها را بررسی می‌کند |
| `prisma/data/ingredient-registry-repairs.json` | اصلاح صریح واحد و taxonomy ردیف‌های موجود | ورودی Import با `update_existing`; پیش از اجرا dry-run شود |
| `docs/INGREDIENT-CATALOG-CURATION.fa.md` | دامنه، قواعد دسته‌بندی و سیاست واحد/منبع رجیستری مواد | راهنمای نگهداری و پذیرش داده |
| `prisma/data/ingredient-import-candidates.json` و `ingredient-import-ledger.json` | ورودی و سابقهٔ ابزارهای واردسازی USDA | ورودی عملیاتی؛ حذف نشوند |
| `prisma/seed-*.mjs`, `prisma/seed-*.ts` | seedهای taxonomy، tag، registry، برنامه و دادهٔ نمایشی | پیش از اجرا اثر هر seed را بررسی کنید؛ seed اجرای خودکار deploy نیست |
| `prisma/backup-pg.ts`, `prisma/verify-backup-pg.ts` | snapshot داده و بازپخش آزمایشی | بدون Docker؛ restore فقط روی دیتابیس مستقل `byte_test` |
| `scripts/` | کارهای زمان‌بندی‌شدهٔ analytics و tier و ابزارهای audit | jobها را با scheduler امن و از روی راهنمای عملیات اجرا کنید |
| `docs/` و `ARCHITECTURE.md` | PRD، business plan، معماری، برند، SEO، عملیات و راهنماهای تحویل | اسناد منبع؛ تاریخ و محدودیت شواهد هر سند را بخوانید |
| `design-audit/` و `docs/launch-audit-*/` | گزارش و تصویرهای audit قبلی | شواهد تاریخی و قابل‌ردیابی؛ cache ساخت نیستند و حفظ شده‌اند |
| `Caddyfile` | reverse proxy میزبان به برنامهٔ محلی روی پورت ۳۰۰۰ | تنظیم استقرار روی میزبان |

## اتصال بدون Docker

- `pnpm dev` برنامه را روی میزبان اجرا می‌کند و با `.env.local` به Neon توسعه وصل می‌شود.
- `pnpm db:test:prepare` دیتابیس خالی `byte_test` را در پروژهٔ Neon تست آماده می‌کند؛ `pnpm test` هیچ وقت به `DATABASE_URL` توسعه fallback نمی‌کند.
- اسکریپت‌های migration و seed مقصد توسعه را با URLهای Neon allowlistشده تطبیق می‌دهند؛ reset فقط با مقصد تست و تأیید صریح ممکن است.
- فایل‌های Compose و نمونهٔ env مربوط به Docker از مخزن حذف شده‌اند. ارجاعات گزارش‌های تاریخی صرفاً سابقه‌اند، نه وابستگی اجرایی.
- دستورهای جاری در `docs/DATABASE-DEPLOY.md` و backup در `docs/BACKUP.md` هستند.

## وابستگی‌ها و فایل‌های محلی

- `package.json` فهرست وابستگی‌ها و فرمان‌هاست؛ مدیر بستهٔ رسمی `pnpm@11.25.0` و `pnpm-lock.yaml` تنها lockfile مرجع است. نصب تکرارپذیر: `pnpm install --frozen-lockfile`.
- `bun.lock` در بازبینی اکتبر ۲۰۲۶ پس از مقایسه با محیط نصب‌شده حذف شد؛ نسخه‌های قفل‌شده‌اش با Next/React نصب‌شده هم‌خوان نبود. Bun فقط برای چند ابزار نگهداری TypeScript باقی است، نه نصب وابستگی.
- `.env*`, `node_modules/`, `.next/`, `.cache/`, `backups/`, `*.tsbuildinfo` و `next-env.d.ts` فایل‌ها یا داده‌های محلی/تولیدشده‌اند و در Git قرار نمی‌گیرند. `node_modules/` را برای استفادهٔ جاری نگه دارید؛ `.next/` و cacheها در صورت نیاز از نو ساخته می‌شوند.
- فقط `.env.example` برای تنظیم اتصال عمومی باقی می‌ماند؛ فایل‌های محرمانهٔ Neon و تست محلی در Git نیستند.
- فایل ریشهٔ `SmartPLS_Convergent_Validity_Advisor_Report_FA.docx` بخشی از BYTE نیست. محتوایش گزارشی فارسی دربارهٔ تحلیل روایی همگرا در SmartPLS است؛ تا دریافت تصمیم مالک برای حذف، نگه داشته شده است.

## فایل‌های حذف‌شده در این سامان‌دهی

- `package-lock.json` قفل npm قدیمی بود و در سامان‌دهی پیشین حذف شده است؛ نصب امروز فقط از `pnpm-lock.yaml` انجام می‌شود.
- `src/data/ingredients.json`, `products.json`, `tags.json`, `verticals.json`: snapshotهای قدیمی و کوچک بودند و هیچ import اجرایی، استفادهٔ تستی یا نیاز مستندی نداشتند. مسیرهای زمان اجرا از PostgreSQL و رجیستری seed از `prisma/data/registry-p*.json` استفاده می‌کنند؛ توضیح‌های قدیمی کد نیز به‌روزرسانی شدند.

## فرمان‌های راه‌اندازی و بررسی

```powershell
pnpm dev
```

برای بررسی connection و migration بدون اعمال تغییر:

```powershell
pnpm exec prisma migrate status
```

برای backup تازه و بررسی archive:

```powershell
pnpm db:backup
pnpm db:verify
```

`pnpm db:restore` داده را در schema موقت دیتابیس مستقل `byte_test` بازپخش می‌کند و همان schema را پاک می‌کند. دیتابیس کپی‌شدهٔ `neondb` در پروژهٔ تست هدف این فرمان نیست.

گزارش‌های ممیزی قبلی و تعداد تست‌های درج‌شده در آن‌ها تاریخ‌دارند؛ برای وضعیت کنونی، نتیجهٔ فرمان‌های همان commit یا محیط را دوباره اجرا کنید.
