# گزارش اجرای پذیرش و رفع موانع BYTE

تاریخ: ۲۰ اکتبر ۲۰۲۶ · مبنا: workspace فعلی با تغییرات ثبت‌نشده

## نتیجهٔ قابل اتکا

پذیرش فنیِ محلی روی build تولیدی و PostgreSQL موقت موفق شد: `bun install --frozen-lockfile`، TypeScript، ESLint و کل Vitest suite پاس شدند؛ ۱۴۱ فایل و ۱۱۶۰ تست. هر ۲۰ migration روی PostgreSQL 16 دورریختنی اعمال شد. artifact مستقل Next.js ساخته و بسته‌بندی شد و `/api/health`، `/`، `/recipes` و `/sitemap.xml` در smoke test همگی پاسخ ۲۰۰ دادند.

این نتیجه آمادگی staging یا پایلوت اینفلوئنسرها را تأیید نمی‌کند. دیتابیس `byte` محلی هنوز ۱۹ migration از ۲۰ migration پروژه را دارد؛ migration روی آن اجرا نشد. staging، حساب‌های واقعی آزمون، مرورگر تعاملی برای آزمون واکنش‌گرا، زمان‌بندی jobها و backup خارج از میزبان در دسترس/تأییدشده نبودند.

## وضعیت مسائل برنامه

| موضوع | نتیجه و شاهد | وضعیت |
|---|---|---|
| staging، drift و migration | روی DB موقت خالی، هر ۲۰ migration با `migrate deploy` اعمال شد. DB محلی ۱۹ migration دارد؛ وضعیت production نامعلوم است. | باز تا اتصال staging |
| backup و بازیابی | backup پیش از seed و backup وضعیت فعلی هر دو در کانتینر PostgreSQL جدا restore شدند. شمار ردیف‌های Ingredient/Recipe/migration به‌ترتیب در هر دو `250/8/19` بود. | restore محلی تأیید؛ خارج از میزبان و restore عملیاتی باز |
| build تولیدی | build کامل شد؛ TypeScript و تولید ۱۵۰ صفحه نیز موفق بود. بسته‌بندی standalone با اسکریپت قابل‌حمل ویندوز/لینوکس انجام می‌شود. | محلی قبول |
| smoke مسیرهای عمومی | artifact standalone با DB موقت بالا آمد؛ `/api/health`، خانه، `/recipes` و sitemap پاسخ ۲۰۰ دادند. | HTTP smoke قبول؛ آزمون تصویری/مرورگری باز |
| امنیت نقش و مالکیت | کل suite شامل آزمون‌های guard، session، media، creator، Partner، انتشار و API روی DB موقت پاس شد. این ماتریس همهٔ routeها را با حساب staging و cookie واقعی نمی‌پوشاند. | کد و آزمون خودکار قبول؛ پذیرش زنده باز |
| چرخهٔ creator و Partner | آزمون‌های DB-backed برای wizard، مالکیت، پروفایل، ارجاع و تأیید اجرا شدند. upload، رد/اصلاح محتوا و تعلیق حساب در نشست واقعی مرورگری کامل نشد. | جزئی؛ staging لازم است |
| save ادیتور | آزمون‌های موجود داخل suite پاس شدند؛ شبکهٔ کند، ویرایش حین save، retry و خروج با تغییر ذخیره‌نشده در مرورگر واقعی آزموده نشد. | باز |
| صحت محاسبات و SEO | تست‌های محاسبه و JSON-LD در suite پاس شدند؛ تطبیق سیستماتیک رکوردهای واقعی DB تا Cook/Scaler/SEO در staging کامل نشد. sitemap smoke شد. | جزئی؛ دادهٔ staging و Rich Results لازم است |
| Club و پرداخت | فعال‌سازی انجام نشد. Club باید تا آزمون gating تمام projectionها و verify واقعی server-to-server خاموش بماند؛ provider عملیاتی در دسترس نبود. | بسته برای پایلوت |
| analytics و tier | آزمون‌های DB-backed گزارش analytics و محاسبهٔ tier پاس شدند. اجرای هم‌زمان، event دیررس و rerun job در scheduler staging آزموده نشد. یکتایی آمار بر مبنای entity/day در UI و راهنمای عملیات روشن شد. | جزئی؛ پذیرش job باز |
| PATCH پروفایل | آزمون‌های API/DB مرتبط در suite کامل پاس شدند؛ تأیید حساب واقعی و رفتار درخواست‌های جزئی در staging باز است. | کد قبول؛ پذیرش زنده باز |
| پژوهش persona | walkthrough کد جای مشاهدهٔ کاربران واقعی را نمی‌گیرد. | باز |
| عملکرد و ظرفیت | build و smoke محلی موفق‌اند؛ baseline staging برای payload، query، CWV و load test نداریم. هیچ عدد ظرفیت اعلام نمی‌شود. | باز |
| خرید و برنامهٔ غذا | قابلیت جدیدی افزوده نشد؛ تصمیم بعد از دادهٔ پایلوت. | بعد از پایلوت |

## اصلاحات انجام‌شده

- اسکریپت‌های registry، ontology و واردکردن تغذیه حالا `DATABASE_URL` صریح اجرا را بر مقدار `.env` مقدم می‌دانند. تست واحد این اولویت را بررسی می‌کند: [`seed-env.mjs`](../../prisma/seed-env.mjs) و [`registry-seed.test.ts`](../../src/lib/admin/registry-seed.test.ts).
- ontology، حساب‌های نمایشی، Cook demo و آزمون wizard با شناسه‌های فعلی registry هماهنگ شدند؛ seed taxonomy اکنون هر شش vertical را در دیتابیس تازه می‌سازد.
- fixtureهای آزمون انتشار کامل شدند؛ اکنون آزمون DB ثابت می‌کند رسپی ناقص رد می‌شود و پس از داشتن variation، ماده و مرحلهٔ ذخیره‌شده منتشر می‌شود.
- قرارداد آمار یکتا به‌صورت «unique در هر صفحه و روز» مستند شد و برچسب داشبورد آن را روشن می‌کند.
- دستور build با Node فایل‌های static را در standalone کپی می‌کند تا روی Windows به `cp -r` وابسته نباشد. ثبت queryهای Prisma پیش‌فرض خاموش است و با `BYTE_LOG_PRISMA_QUERIES=1` فقط برای عیب‌یابی روشن می‌شود.
- `docs/BACKUP.md` با تعداد و ترتیب seedهای فعلی هماهنگ شد.

## اثر اجرای اشتباه seed روی DB محلی

در نخستین اجرای پذیرش، `seed-registry-p1.mjs` مقدار `DATABASE_URL` اجرا را نادیده گرفت و از `.env` به دیتابیس محلی `byte` وصل شد. این رفتار اصلاح شد؛ اجرای بعدی seed و همهٔ تست‌های DB فقط روی PostgreSQL موقت انجام شدند.

برای تعیین اثر واقعی، backup پیش از اجرا (`byte-20261020-1702.dump`) و backup فعلی (`byte-20261020-2318.dump`) جداگانه restore و مقایسه شدند. شمار ردیف‌ها برابر بود؛ مقدارهای محتوایی Ingredient و associationهای Tag/Vertical نیز برابر بودند. فقط `updatedAt` در ۵۵ ردیف Ingredient تازه شد. گزارش seed از شش مقدار waterFactor می‌گوید، اما مقایسهٔ backupها نشان می‌دهد مقدارهای نهایی‌شان با snapshot پیش از اجرا یکسان‌اند. Recipe، User و تاریخچهٔ migration با آن seed هدف قرار نمی‌گیرند. هیچ migration روی DB محلی اجرا نشد.

`byte-20261020-1702.dump` snapshot پیش از اجراست و `byte-20261020-2318.dump` snapshot وضعیت فعلی؛ هر دو restore در محیط جدا موفق شدند. timestampهای ۵۵ ردیف را به مقدار قبل برنگرداندم، چون این کار نوشتن روی DB فعال است. اگر بازگردانی همین timestampها لازم باشد، باید جداگانه انجام شود.

## دروازهٔ بعدی

پایلوت تا ثبت محیط و owner staging، تأیید migration drift، آزمون نقش‌ها و چرخهٔ محتوا با حساب‌های staging، آزمون تعاملی مرورگر، jobها و restore خارج از میزبان تأیید نمی‌شود. Club و پرداخت واقعی تا پذیرش مستقل خاموش می‌مانند. پس از staging، نتایج این فایل با شاهدهای زنده جایگزین و مسئول هر مورد باز ثبت شود.
