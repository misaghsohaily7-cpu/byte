## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

# BYTE — قوانین کار برای ایجنت

## پروژه

- Next.js 16 (App Router)، React 19، Tailwind v4، Prisma 6 + PostgreSQL، next-auth v4، zod 4، vitest.
- Package manager فقط `pnpm` است. lockfile دیگر نساز و چیزی را با `npm` یا `yarn` نصب نکن.
- نقشه‌ی کامل کد و قراردادها در `ARCHITECTURE.md` است. قبل از تغییر هر بخش، بخش مربوطه‌اش را بخوان. اگر `ARCHITECTURE.md` با کد فرق داشت، کد درست است؛ اختلاف را گزارش بده و حدس نزن.
- مسیرها: `src/app/(site)` سایت عمومی، `src/app/(cook)` حالت‌های اجرای دستور، `src/app/admin` و `src/app/partner` پنل‌ها، `src/app/api`، `src/components`، `src/lib`، `src/data`، `prisma/`، `scripts/`.

## دستورها

- dev: `pnpm dev` (پورت 3000)
- lint: `pnpm lint`
- test: `pnpm test` (روی DB آزمایشی اجرا می‌شود، نه DB اصلی)
- build: `pnpm build` (اسکریپت release؛ خروجی در `.next-release`)

## روش کار

- در هر بار فقط یک تسک. اگر کار دیگری لازم دیدی، فقط پیشنهادش را بنویس و انجامش نده.
- قبل از تغییر: فایل‌های مرتبط را بخوان و پلن کوتاه بده. اسم فایل‌هایی که قرار است عوض شوند را بنویس.
- فقط فایل‌های مربوط به تسک را تغییر بده. ریفکتور، تغییر نام و جابه‌جایی فایل بدون درخواست ممنوع است.
- بعد از تغییر، `pnpm lint` و تست‌های مرتبط را اجرا کن و نتیجه‌ی واقعی را گزارش بده. اگر چیزی را نتوانستی اجرا کنی، صریح بگو. «انجام شد» فقط وقتی که واقعاً اجرا و بررسی شده.
- تست شکست‌خورده را با حذف یا ضعیف‌کردن تست پنهان نکن.
- اگر مطمئن نیستی، بپرس. فایل، API یا قابلیتی که وجود ندارد اختراع نکن.

## ممنوع بدون اجازه‌ی صریح

- دیتابیس: `prisma/schema.prisma`، migration، seed و اسکریپت‌های `db:*`.
- فایل‌های `.env*`: نخوان، چاپ نکن، تغییر نده، commit نکن.
- `package.json` (نصب یا حذف وابستگی)، `pnpm-lock.yaml`، `next.config.ts`، `tsconfig*.json`.
- احراز هویت و نشست (`src/lib/me-guard.ts`، `src/lib/admin-guard.ts`)، پرداخت، `src/lib/cart-math.ts`، `src/lib/rate-limit.ts`.
- `git push`، deploy، انتشار و هر خرید واقعی. Docker حذف شده؛ فایل‌های آن را بازسازی نکن.

## قراردادهای پروژه (از ARCHITECTURE.md)

- دوزبانه: هر فیلد متنی جفت `xxx_fa` / `xxx_en` است. فارسی پیش‌فرض است. متن رابط کاربری در `src/data/ui.json` می‌ماند و با `t()` یا `pickField` خوانده می‌شود؛ متن نمایشی را داخل کامپوننت ننویس.
- جهت صفحه با زبان عوض می‌شود (`dir="rtl"` برای متن). رشته‌های مونو/سیستمی همیشه LTR می‌مانند. ارقام فارسی در نسخه‌ی فارسی.
- قیمت‌ها رشته‌ی ویرایشی‌اند و فقط `src/lib/cart-math.ts` با BigInt از آن‌ها عدد می‌گیرد. جای دیگر روی آن‌ها محاسبه نکن.
- قانون نمایش عمومی محتوا فقط در `src/data/index.ts` است. بعد از هر تغییر انتشار یا تأیید، `revalidateContent()` صدا زده می‌شود.
- ستون‌های JSON پریزما schemaی zod در `src/lib/schemas/content-json.ts` دارند؛ سمت سرور و ادیتور از همان استفاده می‌کنند.
- واحدها: `src/lib/units.ts`. منبع خمیر: `src/lib/tools/dough-source.ts`.
- مرز امنیتی واقعی لایه‌ی API است. چک‌های داخل صفحه فقط UX هستند.
- محتوای پولی نباید در HTML، API، RSC یا کش لو برود.

## UI و ظاهر

- کامپوننت‌های مشترک (shadcn، مسیر طبق `components.json`) را اصلاح کن؛ نسخه‌ی موازی یا تکراری نساز.
- رنگ‌ها، فونت Estedad و لوگوی بایت حفظ شوند.
- قبل از تغییر قرارداد یک کامپوننت مشترک، همه‌ی مصرف‌کننده‌هایش را بررسی کن.
- پنل‌های `admin` و `partner` جزو مهاجرت ظاهری نیستند، مگر اینکه صریح درخواست شود.
- لینک واقعی را به دکمه تبدیل نکن و مقصد لینک‌ها را عوض نکن.

## فایل‌ها و build

- برای build فقط از `.next-release` (و `.next` برای dev) استفاده کن. هیچ‌وقت پوشه‌ی distDir جدید داخل پروژه نساز.
- پروفایل مرورگر، اسکرین‌شات، لاگ و خروجی موقت را فقط در پوشه‌ی temp سیستم بساز، نه داخل ریشه‌ی پروژه.
- هر فایل موقتی که ساختی، در پایان همان تسک پاکش کن.
- هیچ فایل `.tmp-*`، `.next*`، لاگ، پروفایل مرورگر یا `.env*` را add یا commit نکن.

## اشتباهات تکراری

(هر بار ایجنت یک اشتباه را تکرار کرد، یک خط اینجا اضافه کن.)

\## گزارش پایان هر تسک

\- فایل‌های تغییرکرده (خروجی git diff --stat)

\- دستورهایی که واقعاً اجرا کردی و نتیجه‌ی واقعی هرکدام

\- چیزهایی که اجرا نکردی یا نتوانستی بررسی کنی

\- سؤال‌های باز

گزارش کوتاه باشد و ادعای اثبات‌نشده نداشته باشد.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
