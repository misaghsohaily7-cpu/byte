# BYTE — معماری، Tech Stack و راهنمای تحویل فنی

تاریخ تهیه: ۱۸ اکتبر ۲۰۲۶ · بازبینی عملیاتی: ۲۹ اکتبر ۲۰۲۶ · نسخهٔ سند: ۱٫۱ · مخاطب: تیم فنی و پیمانکار

اسناد همراه: [PRD](./PRD.fa.md) · [طرح کسب‌وکار](./BUSINESS-PLAN.fa.md)

## ۱. مبنا و سطح اطمینان

این سند وضعیت کد workspace را شرح می‌دهد؛ تغییرات ثبت‌نشده نیز در مبنا هستند. نسخه‌های جدول، محدودهٔ وابستگی در `package.json` هستند و الزاماً نسخهٔ resolve‌شدهٔ نصب فعلی نیستند. lockfileها باید هنگام تحویل نگه‌داری و با runtime منتخب سازگار شوند.

یادداشت تاریخی: بازبینی اولیه صرفاً مستندات و کد را خواند و در همان مرحله build، تست مرورگری، migration یا آزمون DB اجرا نشد؛ آخرین build ثبت‌شدهٔ آن زمان نیز تأیید نشده بود. این یادداشت وضعیت امروز نیست. در ۲۹ اکتبر ۲۰۲۶، پس از ساخت دیتابیس تست مستقل، build standalone محلی، probeهای DB و smoke HTTP جداگانه اجرا شدند؛ نتایج و محدودیت‌هایشان در `reports/BYTE-remaining-work-prompts-fa.md` ثبت می‌شوند. این آزمون محلی، staging یا ظرفیت production را تأیید نمی‌کند.

## ۲. فناوری‌ها

| لایه | فناوری و نسخهٔ ثبت‌شده | کاربرد |
| --- | --- | --- |
| وب و سرور | Next.js `^16.1.1` (resolve شده: `16.3.5`)، App Router | Server Components، Route Handlers، رندر صفحات و خروجی standalone |
| رابط | React و React DOM `^19.0.0` (resolve شده: `19.3.0`) | کامپوننت‌ها و تعاملات کلاینت |
| زبان | TypeScript `^5` | مدل‌ها و قراردادهای کد |
| استایل | Tailwind CSS `^4`، PostCSS | توکن‌ها، responsive و پوسته‌ها |
| اجزای تعاملی | Radix UI، بسته‌های `1.x` و `2.x` | Dialog، Select، Dropdown و اجزای دسترس‌پذیر پایه |
| آیکن و حرکت | Lucide React `^0.525.0`، CSS و Web Animations API | آیکن خطی و حرکت بومی مرورگر؛ ورود بخش‌ها با IntersectionObserver؛ Crumb دارایی پیکسلی برند است |
| اعتبارسنجی | Zod `^4.0.2` | ورودی API و ساختار داده‌های JSON |
| داده | Prisma و Prisma Client `6.12.0` | مدل relational، query و migration |
| پایگاه داده | PostgreSQL `16.15` در هر دو کانتینر محلی بررسی‌شده | دادهٔ برنامه؛ نسخه و مشخصات میزبان نهایی هنوز تأیید نشده |
| احراز هویت | NextAuth `^4.24.11`، bcryptjs `^3.0.3` | Credentials، Google اختیاری، JWT و هش رمز |
| وضعیت رابط | Context و hooks؛ Zustand `^5.0.6` در dependencies | providerهای زبان، محتوا، علاقه‌مندی و سایر حالت‌ها؛ وجود dependency اثبات استفاده در همهٔ بخش‌ها نیست |
| تصویر و فونت | Sharp `^0.34.3`، Estedad `^5.3.0` | پردازش تصویر و فونت فارسی |
| ابزار توسعه | ESLint `^9`، Vitest `^5.0.0`، Puppeteer Core `^25.12.0` | lint، آزمون‌ها و ابزار مرورگری |
| اجرا | Node.js `24.20.0`، pnpm `11.25.0` | نصب، build و اجرای standalone؛ Bun فقط برای چند اسکریپت نگهداری قدیمی استفاده می‌شود |

منابع: [package.json](../package.json)، [next.config.ts](../next.config.ts)، [schema.prisma](../prisma/schema.prisma). Redis، صف مستقل و سرویس پایش خطای production به‌عنوان سرویس فعال در این بررسی تأیید نشده‌اند.

## ۳. معماری و جریان داده

```mermaid
flowchart TD
  DB[(PostgreSQL)] --> DATA[Server data / repositories]
  DATA --> SNAP[Public snapshot builder]
  SNAP --> CP[ContentProvider]
  CP --> UI[Public screens]
  UI --> API[Next.js Route Handlers]
  API --> GUARD[Live session / role / ownership guards]
  GUARD --> REPO[Repositories + validation]
  REPO --> DB
  REPO --> CACHE[Path revalidation]
```

- صفحات در `src/app`، نمایش‌های عمومی در `src/screens` و اجزای مشترک در `src/components` قرار دارند. API مجزا از پروژهٔ وب یا microservice مستقل وجود ندارد؛ سرور و فرانت در یک برنامهٔ Next هستند.
- `src/data/index.ts` لایهٔ سروری خواندن و mapperهاست؛ `src/data/client.tsx` snapshot را به getterهای همگام کلاینت می‌دهد. layout عمومی از `buildSiteSnapshot()` استفاده می‌کند.
- snapshot عمومی به Client Provider می‌رسد؛ این معماری هزینهٔ payload دارد و سبک‌بودن آن برای هر route باید اندازه‌گیری شود. ادعای «یک query فیزیکی» از یک فراخوانی builder قابل‌استخراج نیست.
- نوشتن از Route Handler، guard، validation و repository عبور می‌کند. در بازآرایی، دسترسی مستقیم پراکنده به Prisma و تغییر قرارداد getterها بدون بررسی مصرف‌کنندگان پذیرفته نیست.
- حالت gating روشن، viewer سروری را به سازندهٔ snapshot می‌دهد؛ این طراحی به‌تنهایی تأیید عدم نشت در تمام projectionها نیست.

### cache و انتشار

صفحات عمومی در بخش‌هایی از پروژه از `revalidate = 60` استفاده می‌کنند؛ سطوح حساب/پنل وابسته به درخواست‌اند. سیاست دقیق هر route باید از export و خواندن session همان route استخراج شود.

`revalidateContent()` خانه، فهرست‌ها، مسیرهای جزئیات، نویسنده/شریک، برچسب‌های مربوط و sitemap را invalidates می‌کند. `revalidateRecipeSelf()` برای ذخیرهٔ محدود رسپی، مسیرهای مشخص خودش را هدف می‌گیرد. پوشش Cook و مسیرهای creator در invalidation باید در پذیرش بررسی شود؛ وجود یک sweep به معنی پوشش خودکار همهٔ routeها نیست.

منابع: [layout عمومی](../src/app/(site)/layout.tsx)، [snapshot](../src/lib/site-content.ts)، [invalidation](../src/lib/revalidate-content.ts).

## ۴. مدل داده و قراردادهای دامنه

| مجموعه | مدل‌های اصلی | رابطه/کاربرد |
| --- | --- | --- |
| هویت و شخصی‌سازی | User، Favorite، SavedFormula، Comment | حساب، علاقه‌مندی، فرمول و دیدگاه |
| طبقه‌بندی | Vertical، Category، Tag | حوزه‌های محصول و برچسب‌گذاری |
| رسپی و مواد | Recipe، RecipeVariation، FormulaItem، Ingredient | خانواده ← نسخه ← ردیف ماده؛ هر ردیف به registry ماده وصل است |
| تحریریه و فروشگاه | Article، Product، ProductVariant، Partner | مقاله و محصول، انتساب و شریک تجاری |
| عضویت و پرداخت | MembershipPlan، Subscription، Payment | پلن، entitlement و دفتر پرداخت |
| عملیات و آمار | Setting، Media، PageView، PageViewDaily | تنظیم، رسانه، بازدید خام و rollup |

وجود مدل، به معنی فعال‌بودن همهٔ استفاده‌های تجاری آن نیست؛ برای مثال چرخهٔ کامل فروش و ارسال تأیید نشده است. داده‌های کوچک چندزبانه یا محتوایی در برخی ستون‌های JSON نگه‌داری و توسط schemaهای Zod اعتبارسنجی/نرمال می‌شوند. ردیف‌های FormulaItem در DB relational هستند؛ شکل public می‌تواند فرمول تودرتو باشد.

### اندازه‌گیری و تغذیه

- `bakers`: درصد نسبت به آرد و محاسبات فرمول نان.
- `standard`: مقدار مطلق همراه واحد؛ نام تاریخی `bakersPct` در برخی لایه‌ها همچنان استفاده شده و باید با mode تفسیر شود.
- `ratio`: مقدار نسبتی؛ نباید به‌طور پیش‌فرض درصد نانوایی فرض شود.
- تبدیل واحد از registry مشترک می‌آید؛ واحد نامعلوم یا تبدیل حجم بدون دادهٔ لازم نباید حدس زده شود. محاسبهٔ تغذیه از مشخصات هر ۱۰۰ گرم مواد و مقدار قابل‌تبدیل انجام می‌شود؛ پوشش ناقص و unknown باید حفظ شود.
- سازگاری `measureMode`، واحد و servings بین DB، mapper، scaler، Cook و JSON-LD از قراردادهای مهم تحویل است.

منابع: [واحدها](../src/lib/units.ts)، [محاسبات نان](../src/lib/bread-math.ts)، [تغذیه](../src/lib/recipe-nutrition.ts)، [scaler پخت](../src/lib/cook/scaler.ts).

### انتشار و دسترسی

انتشار عمومی با published، تأیید و سیاست partner مرتبط است؛ نسخه‌ها نیز projection عمومی منتشرشده دارند. وضعیت master دو زبان با OR انتشار زبان‌ها ساخته می‌شود. gate مشترک انتشار بر دادهٔ ذخیره‌شده اعمال می‌شود. creator حق تعیین مالک یا وضعیت انتشار/تأیید را ندارد و ویرایش محتوای تأییدشده نیازمند بازبینی دوباره است.

پیش‌نمایش مسیر مستقل با guard و سیاست no-store/noindex دارد. قواعد باید در API و صفحه/RSC مستقل از منو حفظ شوند. [gate انتشار](../src/lib/recipe-publish-gate.ts) و [گارد پیش‌نمایش](../src/lib/preview-guard.ts) مرجع‌اند؛ این توصیف تأیید امنیت جامع نیست.

## ۵. هویت، رسانه و خدمات جانبی

### احراز هویت

NextAuth با JWT سی‌روزه و Credentials کار می‌کند. Google به credentials محیط و پرچم UI وابسته است. رمز با bcrypt بررسی می‌شود؛ `isActive` و `sessionVersion` برای غیرفعال‌سازی و ابطال نشست به‌کار می‌روند. مسیر update نسخهٔ نامعتبر را نباید تازه و معتبر کند. مسیرهای حساس نقش/وضعیت زنده را از DB بررسی می‌کنند.

محدودکنندهٔ ورود و سایر rate limitها در حافظهٔ process هستند؛ در استقرار چند instance، اشتراک محدودیت‌ها حل‌شده فرض نمی‌شود. IP پشت reverse proxy به تنظیم درست هدرهای قابل‌اعتماد وابسته است. ارسال واقعی ایمیل بازیابی و OAuth باید جداگانه در staging تأیید شوند.

منابع: [auth](../src/lib/auth.ts)، [admin guard](../src/lib/admin-guard.ts)، [me guard](../src/lib/me-guard.ts)، [creator access](../src/lib/influencer-access.ts).

### رسانه و SEO

مسیر upload ادمین فایل تصویر را از نظر نوع، حجم، پسوند و magic bytes بررسی و در `public/uploads` ذخیره می‌کند. این ذخیره محلی است؛ volume پایدار، backup فایل‌ها و دسترسی فایل در خروجی standalone باید تأمین شود. راهکار object storage/CDN فعال تأیید نشده است.

metadata، canonical، sitemap، robots و JSON-LD در پروژه وجود دارند. serializer دادهٔ JSON-LD کاراکترهای خطرناک HTML را escape می‌کند. وجود این اجزا تضمین رتبهٔ جست‌وجو یا صحت کامل محتوای ساختاریافته نیست. منابع: [upload](../src/app/api/admin/upload/route.ts)، [JSON-LD](../src/lib/seo/jsonld.ts)، [SEO](./SEO.md).

### analytics، tier و پرداخت

بازدید خام و روزانه در PostgreSQL ذخیره می‌شوند. job تجمیع آمار و job محاسبهٔ tier وجود دارند؛ ترتیب اجرا، عدم هم‌پوشانی، retention و alert باید در سرور پیاده و تأیید شوند. وجود آمار بازدید معادل رصد کامل eventهای محصول نیست.

پرداخت پشت `PaymentProvider` قرار دارد؛ فقط `MockProvider` در registry فعالِ کد ثبت شده است. `PAYMENT_PROVIDER=zarinpal` با وجود پذیرش نام در env schema، پیاده‌سازی واقعی نمی‌سازد و در زمان استفاده خطا می‌دهد. Club برای لانچ اول غیرفعال بماند تا مسیرهای مهمان/عضو و عدم حضور متن پولی در پاسخ‌ها تأیید شوند.

منابع: [Providerها](../src/lib/payments/index.ts)، [قرارداد پرداخت](../src/lib/payments/provider.ts)، [job آمار](../scripts/aggregate-analytics.mjs)، [job tier](../scripts/calculate-tiers.mjs).

## ۶. راه‌اندازی محلی و تنظیم محیط

پیش‌نیازهای تأییدشدهٔ این checkout: Node.js 24، pnpm 11.25.0، Next.js 16.4.3 و Prisma 6.12.0. توسعه و تست از PostgreSQL مدیریت‌شدهٔ Neon استفاده می‌کنند؛ Docker Desktop یا PostgreSQL محلی پیش‌نیاز اجرای Byte نیست. `pnpm-lock.yaml` تنها lockfile مرجع است؛ نصب تکرارپذیر با `pnpm install --frozen-lockfile` انجام می‌شود. Bun فقط در چند ابزار نگهداری TypeScript استفاده می‌شود.

1. dependencies را با `pnpm install --frozen-lockfile` نصب کنید.
2. از [`.env.example`](../.env.example) فایل محلی بسازید و مقادیر را از کانال امن تنظیم کنید. فایل env در Git یا بستهٔ تحویل عمومی قرار نگیرد.
3. `DATABASE_URL` و `DIRECT_URL` به یک DB منطقی همان محیط اشاره کنند. بدون pooler می‌توانند یکسان باشند؛ اتصال مستقیم برای migration لازم است. لوکال و سرور DB مستقل دارند.
4. روی DB موجود ابتدا وضعیت schema/migration را فقط بررسی کنید؛ پس از هر تغییر schema کلاینت را با `pnpm db:generate` بسازید و پس از آماده‌بودن schema، سایت را با `pnpm dev` اجرا کنید.
5. سایت محلی در آدرس `http://localhost:3000` عرضه می‌شود. دیتابیس از `.env.local` و بدون اجرای Docker تأمین می‌شود.

| متغیر | نقش و شرط |
| --- | --- |
| DATABASE_URL | اتصال runtime؛ الزامی |
| DIRECT_URL | اتصال مستقیم Prisma؛ در schema استفاده می‌شود، حتی اگر env validator آن را optional بداند |
| NEXTAUTH_SECRET | secret مستقل حداقل ۳۲ کاراکتر |
| NEXTAUTH_URL | origin درست محیط؛ در production برابر HTTPS اصلی |
| ANALYTICS_SALT | secret مستقل حداقل ۳۲ کاراکتر؛ production الزامی |
| PAYMENT_PROVIDER | برای وضعیت فعلی فقط `mock` قابل‌استفاده است |
| NEXT_PUBLIC_GOOGLE_ENABLED و GOOGLE_CLIENT_* | فقط در صورت راه‌اندازی و پذیرش Google |
| REVALIDATE_SECRET و ADMIN_SETUP_TOKEN | فقط برای مسیرهای عملیاتی مربوط؛ secret محسوب می‌شوند |

این جدول مقدار واقعی هیچ محیطی را منعکس نمی‌کند. `ADMIN_EMAILS` در schema تنظیمات legacy وجود دارد و نباید مبنای اعطای عمومی نقش privileged تلقی شود.

## ۷. بررسی و استقرار

| دستور | کاربرد و محدودیت |
| --- | --- |
| `pnpm dev` | Next dev روی پورت ۳۰۰۰ |
| `pnpm exec tsc --noEmit` | بررسی TypeScript |
| `pnpm lint` | lint بدون اصلاح خودکار |
| `pnpm test` | مجموعهٔ Vitest روی PostgreSQL مستقل `byte_test`؛ پیش از اجرا `pnpm db:test:prepare` |
| `pnpm build` | ساخت release در `.next-release` و کپی static/public برای standalone |
| `pnpm start` | اجرای نسخهٔ standalone با Node؛ پورت و HOSTNAME از محیط گرفته می‌شوند |
| `pnpm exec prisma migrate status` | بررسی اتصال و تاریخچه، پیش از هر تصمیم migration |
| `pnpm db:migrate:deploy` | اعمال migrationهای ثبت‌شده، فقط پس از backup و بررسی staging؛ نیازمند `BYTE_DB_TARGET` صریح |

`db:migrate` به `prisma migrate dev` وصل است و برای production نیست. `db:push` و `db:reset` روی DB اصلی production اجرا نشوند. seed و تست fixtureدار روی DB فعلی/production انجام نشوند؛ آزمون integration به DB آزمایشی مستقل نیاز دارد.

مسیر استقرار مورد انتظار: نصب تکرارپذیر ← بررسی drift و migration روی staging مستقل ← build و smoke همان نسخه ← backup معتبر production ← اعمال migration مصوب ← اجرای standalone پشت HTTPS ← health و smoke. مشخصات میزبان، CI/CD و وضعیت اجرای این مسیر تأیید نشده‌اند.

`GET /api/health` در صورت query موفق DB پاسخ 200 و در عدم دسترسی پاسخ 503 می‌دهد؛ health جای آزمون تمام قابلیت‌ها را نمی‌گیرد. jobها به ترتیب آمار سپس tier روزانه و بدون هم‌پوشانی اجرا شوند. بکاپ خارج از میزبان و restore در محیط مستقل لازم است. علاوه بر DB، رسانه و تنظیمات لازم برای بازیابی نیز پوشش داده شوند.

مراجع اجرایی: [DATABASE-DEPLOY](./DATABASE-DEPLOY.md)، [BACKUP](./BACKUP.md)، [LAUNCH-OPS](./LAUNCH-OPS.md).

## ۸. چک‌لیست تحویل و محدودیت‌ها

- commit، lockfile، runtime و migration set تحویلی مشخص و نتیجهٔ build روی همان نسخه ثبت شود.
- آزمون‌های مهمان/مالک/غیرمالک/staff، session باطل‌شده، انتشار دو زبان، draft و محتوای Club در DB مستقل پذیرفته شوند.
- موبایل/دسکتاپ، RTL/LTR، روشن/تیره، focus و Cook Mode با شبکهٔ کند بررسی شوند.
- صحت ذخیرهٔ ادیتور و محاسبات از DB تا نمایش تأیید شود؛ تست واحد و ایستا به‌تنهایی کفایت نمی‌کند.
- queryها، JS/RSC، cache سرد/گرم و Web Vitals در production build اندازه‌گیری شوند؛ ظرفیت بدون load test اعلام نشود.
- ذخیرهٔ پایدار uploads، TLS/هدرها، secretها، jobها، alert، backup و restore شاهد داشته باشند.
- گزارش [ممیزی ۱۷ اکتبر](./launch-audit-2026-10-17/REPORT.fa.md) یک سابقهٔ تاریخی است؛ اصلاح یا بازبودن هر یافته با کد و تست فعلی تعیین شود. [ARCHITECTURE](../ARCHITECTURE.md) مرجع تکمیلی است و در اختلاف با کد زنده باید بازبینی شود.

آمادگی لانچ، اتصال درگاه واقعی، تحویل ایمیل، تنظیمات سرور، ظرفیت و پذیرش کامل امنیت/عملیات در این سند تأیید نشده‌اند. این موارد باید در صورت‌جلسهٔ تحویل با مسئول و شاهد اجرایی بسته شوند.
