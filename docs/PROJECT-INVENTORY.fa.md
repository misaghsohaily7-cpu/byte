# فهرست مرکزی فایل‌ها و داده‌های BYTE

آخرین بازبینی: ۲۹ اکتبر ۲۰۲۶

این سند مشخص می‌کند هر بخش از مخزن چه نقشی دارد، منبع اصلی داده کجاست، کدام فایل‌ها محلی یا تولیدشده‌اند و PostgreSQL محلی چگونه نگهداری می‌شود. این فهرست اسرار اتصال یا اطلاعات حساب‌ها را نگه نمی‌دارد.

## وضعیت عملیاتی فعلی

- PostgreSQL محلی با Docker Compose و سرویس `db` اجرا می‌شود. کانتینر `byte-postgres` از تصویر PostgreSQL 16 و volume پایدار `byte-pgdata` استفاده می‌کند؛ پورت فقط روی `127.0.0.1:5432` در دسترس است.
- دیتابیس برنامه `byte` است. دیتابیس سیستمی `postgres` نیز باقی می‌ماند و نباید حذف شود. دیتابیس سرور، در صورت وجود، نمونه‌ای مستقل است و به دیتابیس لوکال وصل نیست.
- `.env` و `.env.docker` فقط روی همین محیط هستند و در Git نادیده گرفته می‌شوند. نمونه‌های قابل‌اشتراک `.env.example` و `.env.docker.example` هستند؛ مقدار واقعی رمز در آن‌ها نیست.
- اتصال برنامه به دیتابیس Compose با probe فقط‌خواندنی در ۲۹ اکتبر ۲۰۲۶ دوباره تأیید شد. هر ۳۲ migration مخزن در دیتابیس ثبت شده و pending migration وجود ندارد؛ آخرین migration `20261027120000_recipe_related_content` است.
- شمارش دوبارهٔ دیتابیس محلی در ۲۹ اکتبر ۲۰۲۶: ۱۰۷ خانوادهٔ دستور، ۱۰۹ روایت، ۵ مقاله، ۷ محصول، ۵۳۰ ماده، ۱۲۱ برچسب، ۳۰ دسته و ۶ دنیا. این اعداد snapshot محلی هستند، نه تعهدی برای محیط دیگر.
- backup تازهٔ `backups/byte-20261020-1702.dump` قابل‌خواندن بود و روی PostgreSQL موقتِ جداگانه restore شد؛ تعداد ردیف‌های ۲۹ جدول با مبدا برابر بود. فایل‌های پوشهٔ `backups/` محلی و خارج از Git می‌مانند.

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
| `prisma/db-*.ts`, `prisma/backup-pg.ts`, `prisma/verify-backup-pg.ts` | backup، بررسی archive، row count و restore drill | اسکریپت‌های DB؛ restore helper دیتابیس موقت را در همان instance می‌سازد و فقط برای نمونهٔ غیرتولیدی است |
| `scripts/` | کارهای زمان‌بندی‌شدهٔ analytics و tier و ابزارهای audit | jobها را با scheduler امن و از روی راهنمای عملیات اجرا کنید |
| `docs/` و `ARCHITECTURE.md` | PRD، business plan، معماری، برند، SEO، عملیات و راهنماهای تحویل | اسناد منبع؛ تاریخ و محدودیت شواهد هر سند را بخوانید |
| `design-audit/` و `docs/launch-audit-*/` | گزارش و تصویرهای audit قبلی | شواهد تاریخی و قابل‌ردیابی؛ cache ساخت نیستند و حفظ شده‌اند |
| `Caddyfile` | reverse proxy میزبان به برنامهٔ محلی روی پورت ۳۰۰۰ | تنظیم استقرار روی میزبان؛ Compose برنامه را اجرا نمی‌کند |

## Docker و اتصال لوکال

- `compose.yaml` فقط PostgreSQL را مدیریت می‌کند؛ برای برنامه Dockerfile یا Compose سرویس Next.js در مخزن وجود ندارد.
- volume `byte-pgdata` از نوع external تعریف شده تا `docker compose down` یا حذف سرویس، دادهٔ دیتابیس را پاک نکند. در محیط تازه ابتدا volume را بسازید، سپس `docker compose up -d db` را اجرا کنید.
- `.env.docker.example` را به `.env.docker` کپی و مقادیر محلی را تنظیم کنید. کاربر، رمز و نام دیتابیس داخل `.env.docker` باید با `DATABASE_URL` و `DIRECT_URL` در `.env` یکی باشد؛ URL کامل را در Git یا چت قرار ندهید.
- کانتینرها و volumeهای قدیمیِ `cool_carver` و `flamboyant_turing` بررسی شدند؛ هر دو volume خالی بودند و PostgreSQL به‌دلیل نبود رمز اولیه‌سازی نشده بود، بنابراین فقط همان موارد خالی حذف شدند.
- volume ناشناس کانتینر فعال پس از backup تازه به `byte-pgdata` کپی شد؛ فایل‌ها قبل از راه‌اندازی مقایسه شدند. پس از سلامت Compose، اتصال برنامه و وضعیت migration، کپی قدیمیِ تأییدشده حذف شد. اکنون یک کانتینر محلی و یک volume دادهٔ فعال وجود دارد.
- دستورهای روزمره در `docs/DATABASE-DEPLOY.md` و backup در `docs/BACKUP.md` هستند. از `docker compose down --volumes`، `prisma migrate reset` یا `prisma db push` برای دیتابیس ارزشمند استفاده نکنید.

## وابستگی‌ها و فایل‌های محلی

- `package.json` فهرست وابستگی‌ها و فرمان‌هاست؛ مدیر بستهٔ رسمی `pnpm@11.25.0` و `pnpm-lock.yaml` تنها lockfile مرجع است. نصب تکرارپذیر: `pnpm install --frozen-lockfile`.
- `bun.lock` در بازبینی اکتبر ۲۰۲۶ پس از مقایسه با محیط نصب‌شده حذف شد؛ نسخه‌های قفل‌شده‌اش با Next/React نصب‌شده هم‌خوان نبود. Bun فقط برای چند ابزار نگهداری TypeScript باقی است، نه نصب وابستگی.
- `.env`, `.env.docker`, `node_modules/`, `.next/`, `.cache/`, `backups/`, `*.tsbuildinfo` و `next-env.d.ts` فایل‌ها یا داده‌های محلی/تولیدشده‌اند و در Git قرار نمی‌گیرند. `node_modules/` را برای استفادهٔ جاری نگه دارید؛ `.next/` و cacheها در صورت نیاز از نو ساخته می‌شوند.
- `.env.example` و `.env.docker.example` template هستند و نباید رمز واقعی در آن‌ها قرار گیرد.
- فایل ریشهٔ `SmartPLS_Convergent_Validity_Advisor_Report_FA.docx` بخشی از BYTE نیست. محتوایش گزارشی فارسی دربارهٔ تحلیل روایی همگرا در SmartPLS است؛ تا دریافت تصمیم مالک برای حذف، نگه داشته شده است.

## فایل‌های حذف‌شده در این سامان‌دهی

- `package-lock.json` قفل npm قدیمی بود و در سامان‌دهی پیشین حذف شده است؛ نصب امروز فقط از `pnpm-lock.yaml` انجام می‌شود.
- `src/data/ingredients.json`, `products.json`, `tags.json`, `verticals.json`: snapshotهای قدیمی و کوچک بودند و هیچ import اجرایی، استفادهٔ تستی یا نیاز مستندی نداشتند. مسیرهای زمان اجرا از PostgreSQL و رجیستری seed از `prisma/data/registry-p*.json` استفاده می‌کنند؛ توضیح‌های قدیمی کد نیز به‌روزرسانی شدند.

## فرمان‌های راه‌اندازی و بررسی

```powershell
docker compose up -d db
docker compose ps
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

`db:restore` در پروژه فعلی، دیتابیس `byte_restore` را در همان PostgreSQL instance می‌سازد و حذف می‌کند. برای آزمون restore که instance اصلی را کاملاً دست‌نخورده بگذارد، یک کانتینر موقت جدا و بدون شبکه/پورت بسازید؛ راهنمای روش در `docs/DATABASE-DEPLOY.md` آمده است.

گزارش‌های ممیزی قبلی و تعداد تست‌های درج‌شده در آن‌ها تاریخ‌دارند؛ برای وضعیت کنونی، نتیجهٔ فرمان‌های همان commit یا محیط را دوباره اجرا کنید.
