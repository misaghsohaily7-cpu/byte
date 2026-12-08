# چک‌لیست استقرار پروداکشن بایت (BYTE Production Deployment Checklist)

> راهنمای عملی پیش از انتشار و عملیات پروداکشن (Docker-free، Next.js 16 + Prisma 6 + Neon PostgreSQL).
> این سند **فقط نام متغیرها** را فهرست می‌کند؛ هرگز مقدار واقعی کلیدها یا فایل‌های `.env*` را در ریپازیتوری، لاگ یا خروجی ترمینال ثبت نکنید.
> برای جزئیات تکمیلی بکاپ و عملیات دیتابیس به [DATABASE-DEPLOY.md](./DATABASE-DEPLOY.md)، [BACKUP.md](./BACKUP.md) و [LAUNCH-OPS.md](./LAUNCH-OPS.md) مراجعه کنید.

---

## ۱. دستورات الزامی پیش از استقرار (Pre-Deploy Gates)

روی همان commit نهایی که برای انتشار انتخاب شده، تمام مراحل زیر را به ترتیب اجرا کنید و از خروج `0` هر مرحله مطمئن شوید:

```bash
# 1) بررسی تایپ‌های TypeScript
pnpm exec tsc --noEmit

# 2) بررسی ESLint و قوانین React Compiler
pnpm lint

# 3) اجرای کامل تست‌ها روی دیتابیس ایزوله byte_test
pnpm test

# 4) ساخت بیلد پروداکشن در مسیر رسمی .next-release
pnpm build

# 5) بررسی پیش‌پرواز آمادگی محیط و آرتیفکت‌ها (بدون خواندن .env* و بدون چاپ مقادیر)
node scripts/deployment-readiness.mjs

# (اختیاری) حالت سخت‌گیرانه که روی WARN هم exit code 1 برمی‌گرداند:
node scripts/deployment-readiness.mjs --strict
```

- اطمینان حاصل کنید پوشه‌ی `.next-release/BUILD_ID` و `.next-release/routes-manifest.json` روی همان commit ساخته شده‌اند.
- هیچ فایل موقت یا `.env*` در `git status` وجود نداشته باشد.

---

## ۲. مهاجرت دیتابیس و تنظیمات Pooler در Neon (Database Migrations & Pooling)

1. **پیش از مهاجرت پروداکشن:**
   - یک بکاپ مستقل و تأییدشده از دیتابیس پروداکشن بگیرید (و ابتدا مهاجرت را روی `staging` با `BYTE_DB_TARGET=staging` تست کنید).
   - با اتصال فقط-خواندنی، وضعیت `current_database()` و جدول `_prisma_migrations` را بررسی کنید؛ از `db push` یا `migrate reset` روی پروداکشن هرگز استفاده نکنید.
2. **اجرای امن مهاجرت پروداکشن:**
   ```bash
   BYTE_DB_TARGET=production pnpm db:migrate:deploy
   ```
   (در PowerShell: `$env:BYTE_DB_TARGET = "production"; pnpm db:migrate:deploy`)
3. **تنظیمات پیشنهادی Neon Pooler (`src/lib/db-pool.ts`):**
   - `DATABASE_URL`: آدرس **Pooled** (`-pooler.*.neon.tech` همراه با `sslmode=require&pgbouncer=true`) برای ترافیک runtime اپلیکیشن.
   - `DIRECT_URL`: آدرس **Direct (غیر Pooler)** همان دیتابیس برای اجرای `prisma migrate deploy`.
   - ماژول `src/lib/db-pool.ts` برای آدرس‌های `postgres://` / `postgresql://` به‌صورت خودکار مقادیر ایمن زیر را تنظیم می‌کند (مگر آنکه پارامتر صریحی داخل خود URL وجود داشته باشد):
     - `connection_limit=12` (قابل تنظیم با `BYTE_DB_CONNECTION_LIMIT` بین ۱ تا ۱۰۰)
     - `connect_timeout=15` (پیشگیری از خطای فوری `P1001` هنگام cold start در Neon)
     - `pool_timeout=20` (جذب جهش‌های کوتاه همزمانی بدون شکست فوری درخواست‌ها)

---

## ۳. متغیرهای محیطی الزامی و توصیه‌شده (Environment Variables — Names Only)

> تمام مقادیر باید در Secret Manager هاست تزریق شوند (تطبیق با `src/lib/env.ts` و `scripts/deployment-readiness.mjs`).

### الف) الزامی برای بالا آمدن پروداکشن (Required)

| نام متغیر | کاربرد | الزام فرمت |
| --- | --- | --- |
| `NODE_ENV` | حالت اجرا | `production` |
| `DATABASE_URL` | اتصال runtime پریزما (Neon Pooler) | `postgresql://...` با `sslmode=require` |
| `NEXTAUTH_SECRET` | امضای نشست‌های وب و کلید پایه | حداقل ۳۲ کاراکتر تصادفی امن |
| `NEXTAUTH_URL` | مبنای اصلی آدرس سایت و callbackها | آدرس `https://...` |
| `ANALYTICS_SALT` | هش‌کردن یک‌طرفه شناسه‌های آنالیتیکس | حداقل ۳۲ کاراکتر مستقل از سایر کلیدها |

### ب) توصیه‌شده و یکپارچه‌سازی‌های پروداکشن (Recommended & Integrations)

| گروه | نام متغیرها | توضیح |
| --- | --- | --- |
| **سایت و دیتابیس** | `DIRECT_URL`, `NEXT_PUBLIC_SITE_URL`, `BYTE_DB_CONNECTION_LIMIT`, `BYTE_TRUSTED_PROXY_HOPS` | اتصال مستقیم مهاجرت، آدرس عمومی SEO، محدودیت pool و تعداد پروکسی‌های مورد اعتماد |
| **Redis توزیع‌شده (L2 + Rate Limit)** | `UPSTASH_REDIS_REST_URL` (یا `REDIS_REST_URL`), `UPSTASH_REDIS_REST_TOKEN` (یا `REDIS_REST_TOKEN`) | همگام‌سازی کش L1/L2 بین چند اینستنس و Rate Limit توزیع‌شده |
| **ذخیره‌سازی مدیا (S3 / ArvanCloud / R2)** | `MEDIA_DRIVER=s3`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_PUBLIC_BASE_URL` (یا `S3_PUBLIC_URL`), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | الزامی برای محیط‌های چنداینستنسی و پایداری فایل‌های آپلودی |
| **درگاه پرداخت** | `PAYMENT_PROVIDER` (`zarinpal` یا `zibal`), `ZARINPAL_MERCHANT_ID`, `ZARINPAL_SANDBOX=false`, `ZIBAL_MERCHANT`, `ZIBAL_SANDBOX=false` | تا پیش از تأیید callback واقعی در استیجینگ روی `mock` یا sandbox نگه دارید |
| **پیامک (SMS OTP و تراکنشی)** | `SMS_API_KEY` | همراه با تنظیم پروایدر (`kavenegar` / `sms_ir` / `melipayamak`) در تنظیمات پنل ادمین |
| **ایمیل تراکنشی (Resend / HTTP)** | `BYTE_EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`, `BYTE_EMAIL_FROM` (یا `BYTE_EMAIL_TRANSPORT=http`, `BYTE_EMAIL_ENDPOINT`, `BYTE_EMAIL_API_KEY`) | ارسال ایمیل تأیید حساب و بازیابی رمز |
| **کرون‌ها و Revalidate داخلی** | `BYTE_RECONCILE_SECRET`, `BYTE_INVENTORY_SECRET`, `BYTE_MEMBERSHIP_REMINDER_SECRET` (یا fallback `BYTE_CRON_SECRET`), `REVALIDATE_SECRET` | احراز هویت ثابت‌زمان (constant-time) برای endpointهای داخلی |
| **موبایل و امنیت پنل** | `MOBILE_JWT_SECRET`, `ADMIN_MFA_RECOVERY_TOKEN`, `ADMIN_EMAILS` | کلید مستقل JWT موبایل، بازیابی MFA ادمین |
| **Google OAuth (اختیاری)** | `NEXT_PUBLIC_GOOGLE_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | در صورت فعال‌سازی ورود با گوگل |
| **راه‌اندازی اولیه (پس از Setup حذف شود)** | `ADMIN_BOOTSTRAP_TOKEN` / `ADMIN_SETUP_TOKEN` | پس از ایجاد اولین ادمین، حتماً از محیط پروداکشن حذف (unset) شود |

---

## ۴. چک‌لیست سرویس‌های بیرونی (External Services Checklist)

- [ ] **Neon PostgreSQL:** پروژه پروداکشن مجزا از `dev`/`test`، فعال بودن Point-in-Time Restore / بکاپ روزانه خارج از هاست، تأیید آدرس `-pooler` در `DATABASE_URL` و غیر-pooler در `DIRECT_URL`.
- [ ] **Upstash / HTTP REST Redis:** تأیید دسترسی شبکه از سرور اپ به `UPSTASH_REDIS_REST_URL` و پاس شدن بخش `checks.redis: "ok"` در `/api/health`.
- [ ] **ArvanCloud S3 / Cloudflare R2:** ساخت Bucket، تنظیم دسترسی عمومی خواندن (یا CDN روی `S3_PUBLIC_BASE_URL`)، محدودسازی کلید IAM فقط به همان Bucket، و تست یک آپلود واقعی از پنل.
- [ ] **ZarinPal و Zibal:** ثبت دقیق دامنه‌ی `https://...` و آدرس callback در پنل درگاه، قرار دادن `*_SANDBOX=false` پس از تست استیجینگ، و تست یک تراکنش آزمایشی و استعلام (verify/reconcile).
- [ ] **SMS Provider:** تأیید اعتبار پنل، قالب OTP (پترن)، شماره‌ی ارسال‌کننده، و وضعیت `smsOptOut` برای پیامک‌های غیرضروری.
- [ ] **Resend (Transactional Email):** تأیید رکوردهای DNS دامنه (SPF / DKIM / DMARC) و ارسال آزمایشی ایمیل تأیید حساب و بازیابی رمز از آدرس `BYTE_EMAIL_FROM`.
- [ ] **Reverse Proxy / TLS:** فعال بودن HTTPS اجباری، بازنویسی صحیح `X-Forwarded-Proto` توسط پروکسی و تنظیم دقیق `BYTE_TRUSTED_PROXY_HOPS`.

---

## ۵. Health Probes (مانیتورینگ سلامت سرویس)

| مسیر | نوع Probe | رفتار و کد وضعیت |
| --- | --- | --- |
| `GET /api/health/live` | **Liveness** | بدون اتصال به دیتابیس یا سرویس بیرونی؛ همیشه `200 { "status": "ok" }` برمی‌گرداند تا قطعی موقت DB باعث ری‌استارت زنجیره‌ای پروسه نشود. |
| `GET /api/health` | **Readiness** | به‌صورت موازی `SELECT 1` روی PostgreSQL و `PING` روی Redis (در صورت پیکربندی) اجرا می‌کند. هدر `Cache-Control: no-store, max-age=0`. در صورت سلامت DB کد `200 { "status": "ok", "checks": { "db": "ok", "redis": "ok" \| "degraded" \| "unconfigured" } }` و در صورت خطای DB کد `503 { "status": "unavailable", "checks": { "db": "unavailable", "redis": ... } }` برمی‌گرداند (بدون افشای هیچ hostname یا secret). |

---

## ۶. زمان‌بندی پیشنهادی Cron Jobها (Recommended Cron Schedule)

> هر جاب فقط از **یک** زمان‌بند (Scheduler) بدون همپوشانی اجرا شود و در صورت کد غیر-`2xx` یا خطا آلارم ثبت گردد. تمام درخواست‌های HTTP داخلی باید هدر احراز هویت (Bearer / secret مطابق روت) را از Secret Manager ارسال کنند.

### الف) HTTP Internal Endpoints (`POST`)

| Endpoint | زمان‌بندی پیشنهادی | Cron Expression | هدف و نکات عملیاتی |
| --- | --- | --- | --- |
| `POST /api/internal/shop-inventory/expire` | هر ۵ دقیقه | `*/5 * * * *` | آزادسازی رزروهای منقضی‌شده‌ی موجودی فروشگاه (پنجره ۱۵ دقیقه‌ای) با کلید `BYTE_INVENTORY_SECRET`. |
| `POST /api/internal/payments/reconcile` | هر ۱۰ دقیقه | `*/10 * * * *` | تطبیق و نهایی‌سازی پرداخت‌های معلق ZarinPal / Zibal با کلید `BYTE_RECONCILE_SECRET`. |
| `POST /api/internal/memberships/expiry-reminders` | روزانه (مثلاً ۰۷:۰۰ UTC / ۱۰:۳۰ تهران) | `0 7 * * *` | ارسال پیامک یادآوری تمدید برای اشتراک‌های فعالی که تا ۳ روز آینده منقضی می‌شوند (با کلید `BYTE_MEMBERSHIP_REMINDER_SECRET` یا fallback `BYTE_CRON_SECRET`، deduplication و رعایت `smsOptOut`). برای بررسی امن بدون ارسال پیامک از `?dryRun=1` استفاده کنید. |

### ب) CLI Scheduled Jobs (روی سرور/رانر داخلی)

| دستور | زمان‌بندی پیشنهادی | Cron Expression | هدف |
| --- | --- | --- | --- |
| `pnpm analytics:aggregate` | روزانه پس از نیمه‌شب UTC | `15 0 * * *` | تجمیع آمار روزانه و پاکسازی رویدادهای خام قدیمی‌تر از ۹۰ روز. |
| `pnpm tiers:calculate` | روزانه پس از آنالیتیکس | `30 0 * * *` | بازمحاسبه‌ی سطح کریتورها و مهلت‌های grace. |

---

## ۷. بررسی سریع پس از استقرار (Post-Deploy Smoke Check)

1. `GET /api/health/live` → `200` و `GET /api/health` → `200` با `checks.db === "ok"` و (در صورت تنظیم Redis) `checks.redis === "ok"`.
2. باز کردن صفحه‌ی اصلی، یک دستور پخت، `/shop`، `/robots.txt` و `/sitemap.xml` روی دامنه HTTPS.
3. فراخوانی آزمایشی `POST /api/internal/memberships/expiry-reminders?dryRun=1` با هدر مجاز و تأیید پاسخ `200 { ok: true, dryRun: true, ... }`.
4. بررسی یک درخواست `/api/v1/recipes/<slug>` و تأیید هدر `X-API-Version: v1`.
5. تأیید حذف `ADMIN_BOOTSTRAP_TOKEN` / `ADMIN_SETUP_TOKEN` پس از ساخت اولین حساب ادمین.
