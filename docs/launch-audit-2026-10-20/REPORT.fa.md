# گزارش ممیزی فنی، نقش‌ها و تجربهٔ BYTE

تاریخ: ۲۰ اکتبر ۲۰۲۶ · مبنای کد: workspace فعلی با تغییرات ثبت‌نشده · نقطهٔ شروع گزارش قدیمی: `f10353a`

> این سند وضعیت زمان ممیزی اولیه را ثبت می‌کند. پذیرش تکمیلی build، تست‌ها و backup پس از آن در [گزارش اجرای پذیرش](./ACCEPTANCE-STATUS.fa.md) آمده است؛ برای وضعیت فعلی به آن مراجعه کنید.

## جمع‌بندی اجرایی

مدل نقش‌ها از نظر مفهومی مناسب است: `admin` برای مدیریت، `editor` و `staff` قدیمی برای پنل محتوا، `influencer` برای تألیف محدود به مالکیت خودش، و Partner به‌صورت رابطهٔ جدا با وضعیت مستقل. این مدل نردبان دسترسی نیست؛ کاربر می‌تواند هم‌زمان نقش محتوایی و رابطهٔ شریک داشته باشد. کد هم در مسیرهای اصلی از guardهای زنده و کنترل مالکیت استفاده می‌کند. با این حال، ممیزی این workspace شکاف‌های واقعی در صفحه‌های Partner، API کتابخانهٔ رسانه، بازاعتباردهی cache و تغییر رمز را پیدا کرد و آن‌ها را اصلاح و با تست handler/guard پوشش داد.

نتیجه، **آمادگی برای ادامهٔ پذیرش فنی و پایلوت داخلی** است، نه تأیید لانچ عمومی. تست‌های متمرکز نقش، انتشار، Cook، محاسبه و مسیرهای اصلاح‌شده پاس شده‌اند؛ TypeScript و ESLint نیز پاس‌اند. build تولیدی با Webpack اجرا شد اما به‌دلیل دسترسی نداشتن به `fonts.googleapis.com` و خطای `EPERM` هنگام ساخت مسیر خروجی `.next/server/...` شکست خورد؛ پس build موفق نیست و باید در محیطی با دسترسی فونت و write سالم دوباره اجرا شود. دیتابیس در دسترس نبود، staging و مرورگر محلی حاضر نبودند؛ بنابراین migration drift، رفتار زندهٔ session، پذیرش تصویری، بار و عملیات بازیابی تأیید نشده‌اند. انتشار عمومی یا فعال‌کردن Club را بر مبنای این گزارش تأیید نکنید.

گزارش [ممیزی ۱۷ اکتبر](../launch-audit-2026-10-17/REPORT.fa.md) یک snapshot تاریخی از کد مبناست و فهرست F01–F27 آن را نباید وضعیت فعلی workspace دانست. در همین workspace، اصلاحات زیادی از آن گزارش قبلاً در کد و تست‌ها وجود داشت؛ این سند وضعیت را بر اساس بازبینی فعلی تفکیک می‌کند.

## روش، دامنه و محدودیت شواهد

- مسیرهای حساس را در زنجیرهٔ `session/role → guard → API یا RSC → repository/query → mapper → رابط` خواندم؛ تمرکز عمیق روی auth، session invalidation، Partner، media، انتشار رسپی، دسترسی creator، Cook، دیدگاه و فیلتر رسپی بود. این یک مرور هدفمند بر مسیرهای پرریسک است، نه ادعای خواندن دستی تک‌تک خطوط تمام vendorها، فایل‌های build، تصاویر و همهٔ مؤلفه‌های کم‌ریسک.
- تغییرات ثبت‌نشدهٔ workspace حفظ شدند. `.env` و مقدارهای محرمانه خوانده یا در گزارش کپی نشدند. migration، seed، reset، fixture تغییردهندهٔ DB و deploy اجرا نشد.
- اتصال PostgreSQL محلی از این محیط ناموفق بود (`P1001` در تست integration). تست‌های وابسته به DB از اجرا کنار گذاشته شدند؛ تست‌های role و handler با DB mockشده‌اند و جای integration واقعی را نمی‌گیرند.
- پس از افزودن آزمون تغییر رمز، ۱۵ فایل متمرکز انتخاب شدند: ۱۴ فایل در اجرای دسته‌ای با ۱۰۳ تست پاس شدند؛ فایل تغذیه به‌علت خطای موقت cache موقت Vite (`ENOENT`) بارگذاری نشد و جداگانه با ۱۷ تست پاس شد. در مجموع این گروه ۱۲۰ تست موفق دارد. در suite گسترده‌تر نیز runner روی ویندوز برای چند فایل همین خطای بارگذاری را داد؛ هفت فایل آسیب‌دیده جداگانه با ۳۸ تست پاس شدند. سه تست کم‌ریسک دیگر جدا اجرا شدند: ۲۴ تست پاس، با هم‌پوشانی یک فایل با گروه قبلی. اعداد گروه‌ها را با هم جمع نمی‌کنم چون هم‌پوشانی دارند.
- `tsc --noEmit` و `eslint .` پاس شدند. `next build --webpack` به‌دلیل `ENOTFOUND fonts.googleapis.com` و سپس `EPERM` هنگام ساخت مسیر در `.next/server/app/admin/(panel)/products/new` شکست خورد؛ این خروجی تولیدی تأییدشده نیست. build معمولی Turbopack هم نتیجهٔ قابل‌اتکا نداد و متوقف شد.
- سرور توسعه را بالا آوردم و مرورگر به آن وصل شد، اما صفحهٔ خانه به‌خاطر خطای Prisma در اتصال به `localhost:5432` پاسخ 500 داد. Docker CLI نتوانست به daemon متصل شود و فرمان start نیز نصب‌نبودن Docker Desktop در محیط فعلی را گزارش کرد؛ هیچ DB یا داده‌ای تغییر نکرد. بنابراین بررسی تصویری routeها، viewportهای مختلف و تعامل واقعی صفحه‌کلید هنوز ممکن نشد.
- walkthroughهای persona در سطح کد و تست انجام شدند. این پژوهش با کاربر واقعی نیست و نرخ موفقیت، زمان انجام کار یا رضایت را اندازه‌گیری نمی‌کند.

## ساختار نقش‌ها و دسترسی

| جایگاه | صفحه و داده | مجوز سروری مورد انتظار | نتیجهٔ بازبینی فعلی |
| --- | --- | --- | --- |
| مهمان | خانه، فهرست، رسپی و محتوای عمومی | فقط projection منتشرشده؛ بدون draft، دادهٔ خصوصی یا mutation نیازمند ورود | فیلتر انتشار و projectionهای عمومی در کد هستند؛ پذیرش زنده در staging باز است |
| کاربر عادی | حساب، علاقه‌مندی، فرمول شخصی، دیدگاه و سبد | فقط دادهٔ شخصی خودش؛ بدون تألیف/انتشار یا ورود به پنل | مرزبندی نقش در guardهای پنل/creator هست؛ آزمون واقعی session و حساب چندجایگاهی باز است |
| اینفلوئنسرِ مالک | پنل creator، رسپی/variation و رسانهٔ خودش | نوشتن فقط داخل مالکیت خودش؛ انتشار و approval در اختیار staff | media IDOR اصلاح شد؛ سایر مسیرهای recipe author با guard مالکیت و تست هدفمند پوشش دارند |
| اینفلوئنسرِ غیرمالک | همان URL یا شناسهٔ متعلق به فرد دیگر | 404/403 پیش از خواندن دادهٔ خصوصی یا تغییر آن | routeهای بررسی‌شده scope مالکیت دارند؛ آزمون جامع همهٔ resourceها در staging باز است |
| editor / staff قدیمی | پنل تحریریه و محتوای کاری | guard پنل با کاربر فعال و sessionVersion معتبر؛ بدون مدیریت نقش | `requirePanel` و تست‌های guard مبنا هستند؛ تفاوت‌های جزئی endpointها در ماتریس staging باید تکمیل شوند |
| admin | پنل مدیریت کاربران و همکاران | عملیات مدیریتی فقط در API admin؛ allow-list نقش؛ session زنده | `requireAdmin` جداست؛ آزمون تغییر نقش و نشست قدیمی روی DB واقعی باز است |
| Partner در انتظار/ردشده/تعلیق | صفحهٔ درخواست و وضعیت خودش | بدون دسترسی به داشبورد تأییدشده؛ فقط رکورد مرتبط با کاربر | مسیر صفحهٔ خصوصی اکنون ابتدا نشست زنده را بررسی می‌کند و سپس وضعیت Partner را می‌خواند |
| Partner تأییدشده | محصولات و رسپی‌های تجاری خودش | رابطهٔ approved + مالکیت + نشست زنده؛ Partner جایگزین role نیست | صفحه‌ها و APIها guard دارند؛ سناریوی تعلیق هم‌زمان با نشست موجود نیازمند integration staging است |
| کاربر چندجایگاهی | مثلاً editor به‌همراه Partner | هر درخواست باید مجوز همان قابلیت را جداگانه احراز کند | مدل رابطه‌ای مناسب است؛ پوشش کامل تمام ترکیب‌های نقش هنوز ماتریس آزمون staging می‌خواهد |

نکتهٔ معماری: منو می‌تواند مقصدی را پنهان کند، ولی permission محسوب نمی‌شود. API و صفحهٔ server-rendered هر دو باید guard داشته باشند؛ این موضوع برای صفحه‌های Partner یک شکاف تأییدشده بود.

### نقشهٔ routeهای حساس بررسی‌شده

| مسیر | نقش/مالک مجاز | کنترل و نتیجهٔ بازبینی |
| --- | --- | --- |
| `/api/admin/recipes` (فهرست/ایجاد) و `slug-check` | editor/staff/admin؛ influencer فقط فضای creator خودش | `requirePanelOrInfluencer`؛ فهرست creator scope دارد و ایجاد influencer به `authorId` سمت سرور و `pending` محدود است |
| `/api/admin/recipes/[id]`, `/edit`, `/variations`, `/variations/[vid]`, `/formula` | panel یا influencer مالک؛ غیرمالک رد | `requireRecipeAuthor` یا `requireVariationAuthor`؛ فیلدهای protected influencer حذف/ثابت می‌شوند؛ شناسهٔ variation باید به family مربوط تعلق داشته باشد |
| `/api/admin/recipes/[id]/publish`, `/api/admin/content/publish`, `/api/admin/approvals/**` | editor/staff/admin | `requirePanel`؛ انتشار از gate repository/server می‌گذرد و با ویرایش influencer وضعیت بازبینی دوباره لازم می‌شود |
| `/api/admin/media` و `/api/admin/media/[id]` | panel؛ influencer فقط فایل‌های `createdBy` خودش | `requirePanelOrInfluencer` و scope مالکیت GET/PATCH/DELETE؛ اصلاح و تست شده |
| `/api/admin/creator/profile`, `/verification`, `/creator/recipes/**` | influencer برای پروفایل/درخواست خودش؛ panel برای کار تحریریه | guard role + شناسهٔ viewer از session؛ creator نمی‌تواند user/role دلخواه انتخاب کند |
| `/api/admin/articles/**`, `/products/**`, `/ingredients/**`, `/tags/**`, `/registries`, `/settings/gating`, `/import`, `/upload` | editor/staff/admin مگر مدیریت اختصاصی | `requirePanel`; انتشار مقاله/محصول endpoint مجزا دارد |
| `/api/admin/users/**`, `/members/**`, `/partners/**`, `/verifications/**` | فقط admin | `requireAdmin`; تغییر نقش allow-list، self-demotion/غیرفعال‌سازی و حذف آخرین admin گارد دارد |
| `/api/admin/setup` | بدون نشست، فقط bootstrap اولین admin | token محیطی و نبود admin هر دو لازم‌اند؛ یک‌بار مصرف منطقی پس از ایجاد admin |
| `/api/partner/apply`, `/upload` | هر user فعال برای درخواست خودش | `requireSessionUser`, rate limit و userId از session؛ upload به Partner همان کاربر وصل می‌شود |
| `/api/partner/products/**`, `/recipes/**` و صفحه‌های `/partner/(dash)/**` | Partner تأییدشده و مالک رکورد | API با `requirePartner`؛ صفحه اکنون نشست زنده را قبل از query خصوصی می‌سنجد |
| `/api/me/**`, `/api/comments` POST, `/api/payments` | نشست فعال با `sessionVersion` برابر | `requireLiveMe`; comments GET عمومی و فقط projection منتشرشده است |
| `/api/auth/register`, NextAuth ورود، forgot/reset password | ثبت‌نام و forgot/reset عمومی با rate limit/token؛ ورود credentials با rate limit | register همیشه `user` می‌سازد؛ reset token یک‌بارمصرف است؛ تغییر رمز پس از اصلاح `requireLiveMe` دارد |
| `/api/payments/callback` و `/api/payments/mock/settle` | public return/callback | callback باید پرداخت را server-to-server verify کند؛ mock settle تنها وقتی provider از نوع mock است فعال می‌شود. Club/payment عملیاتی تأیید نشده است |
| `/api/analytics/track`, `/api/health`, `/api/comments` GET | عمومی با ورودی محدود و خروجی غیرخصوصی | endpointهای عمومی؛ analytics نباید اطلاعات هویتی یا private recipe را حمل کند؛ dashboard analytics نقش‌محور است |

این نقشه مسیرهای حساس و گروه‌های هم‌رفتار را پوشش می‌دهد. صفحه‌های عمومی و RSC با projectionهای `published` بررسی شدند؛ تست کامل هر action با حساب حقیقی هنوز کار staging است.

## یافته‌های قطعی و اصلاح‌شده

### 🔴 صفحه‌های Partner نشست قدیمی/حساب غیرفعال را پیش از خواندن دادهٔ خصوصی نمی‌سنجیدند — اصلاح شد

**شواهد:** [`partner-guard.ts:26`](../../src/lib/partner-guard.ts#L26)، [`partner-guard.ts:52`](../../src/lib/partner-guard.ts#L52)، و صفحه‌های داشبورد و محصول زیر `src/app/partner/(dash)/`.

**محرک:** مراجعه با cookie دارای شناسه، پس از غیرفعال‌شدن حساب یا افزایش `sessionVersion`، به یک صفحهٔ داشبورد که session را مستقیم می‌خواند.

**اثر:** UI و API سیاست متفاوت داشتند؛ صفحهٔ server component ممکن بود پیش از هر درخواست API دادهٔ شریک را بخواند.

**اصلاح/پذیرش:** guard مشترک صفحه، کاربر زنده و sessionVersion را پیش از lookup شریک بررسی می‌کند؛ صفحه‌های خصوصی از آن استفاده می‌کنند. تست guard برای ناشناس، نشست stale/کاربر غیرفعال، وضعیت Partner و نقش orthogonal افزوده شد (`src/lib/partner-guard.test.ts`). تست واقعی cookie با DB در staging باز است.

### 🔴 API کتابخانهٔ رسانه برای اینفلوئنسرها امکان مشاهده یا تغییر رسانهٔ دیگران داشت — اصلاح شد

**شواهد:** [`route.ts:42`](../../src/app/api/admin/media/route.ts#L42)، [`[id]/route.ts:33`](../../src/app/api/admin/media/%5Bid%5D/route.ts#L33)، [`[id]/route.ts:60`](../../src/app/api/admin/media/%5Bid%5D/route.ts#L60).

**محرک:** اینفلوئنسر مستقیماً `GET /api/admin/media` یا PATCH/DELETE شناسهٔ رسانهٔ متعلق به کاربر دیگر را فراخوانی می‌کرد؛ مخفی‌کردن کنترل در پنل مانع API نبود.

**اثر:** افشای فهرست/metadata یا تغییر alt و حذف فایل متعلق به سازندهٔ دیگر.

**اصلاح/پذیرش:** GET و count به `createdBy` محدود شدند؛ PATCH و DELETE نیز شناسه را با مالکیت scope می‌کنند و مورد بیگانه را 404 می‌دهند. تست‌های route در `src/app/api/admin/media/route.test.ts` و `src/app/api/admin/media/[id]/route.test.ts` نقش influencer را می‌سنجند. سیاست رقابت هم‌زمان با حذف رسانه و storage در integration واقعی هنوز نیازمند آزمون است.

### 🟡 API بازاعتباردهی cache نقش را بدون اعتبار session زنده می‌خواند — اصلاح شد

**شواهد:** [`route.ts:40`](../../src/app/api/admin/revalidate/route.ts#L40).

**محرک:** session قدیمی متعلق به حسابی که نقش یا فعال‌بودنش تغییر کرده، POST به endpoint بازاعتباردهی می‌فرستاد.

**اثر:** staff سابق می‌توانست invalidation داخلی محتوا را درخواست کند؛ این endpoint مجوز انتشار محتوا نمی‌دهد، ولی مرز دسترسی مدیریتی ناقص بود.

**اصلاح/پذیرش:** مسیر session از `requirePanel()` عبور می‌کند. احراز secret سروری موجود برای automation مستقل باقی مانده است. تست route در `src/app/api/admin/revalidate/route.test.ts` هر دو مسیر را پوشش می‌دهد؛ secret و staging در این گزارش افشا/آزمون عملیاتی نشده‌اند.

### 🟡 API تغییر رمز نشست زنده و فعال را الزام نمی‌کرد — اصلاح شد

**شواهد:** [`route.ts:20`](../../src/app/api/auth/change-password/route.ts#L20)، [`me-guard.ts:24`](../../src/lib/me-guard.ts#L24)، [`change-password-card.tsx:59`](../../src/components/auth/change-password-card.tsx#L59).

**محرک:** بعد از غیرفعال‌شدن حساب یا تغییر sessionVersion، cookie قدیمی مستقیماً به endpoint تغییر رمز درخواست می‌داد. Handler تنها `session.user.id` را می‌گرفت و `changeUserPassword` هم خود مستقل از وضعیت فعال حساب بود.

**اثر:** مسیر حساس از قاعدهٔ ابطال session سایر endpointها استثنا بود؛ نشست باطل می‌توانست تا حدی که رمز فعلی را می‌دانست، تغییر رمز را انجام دهد.

**اصلاح/پذیرش:** endpoint اکنون `requireLiveMe` را پیش از rate limit و بررسی رمز اجرا می‌کند و session stale/حساب غیرفعال را 401 می‌دهد. چون `sessionVersion` بعد از تغییر رمز افزایش می‌یابد و سیاست امن ما هر نشست موجود را باطل می‌کند، رابط دیگر `update()` برای زنده‌کردن همان نشست را صدا نمی‌زند؛ نشست را می‌بندد و کاربر را به ورود با رمز جدید می‌برد. تست `src/app/api/auth/change-password/route.test.ts` رد نشست stale و تغییر فقط برای شناسهٔ live را پوشش می‌دهد.

### 🟡 ورود Google به شناسهٔ محلی و نقش BYTE متصل نبود — اصلاح شد

**شواهد:** [`auth.ts:38`](../../src/lib/auth.ts#L38)، [`auth.ts:93`](../../src/lib/auth.ts#L93).

**محرک:** ورود Google وقتی فعال باشد، شناسهٔ OAuth را در JWT می‌گذاشت؛ guardهای BYTE به `User.id` محلی و sessionVersion نیاز دارند.

**اثر:** کاربر OAuth ممکن بود در هویت داخلی حساب معتبر نداشته باشد یا به‌اشتباه مسیر حساب/مجوز را طی کند. مورد دوم از کد قبلی اثبات نشده و ادعا نمی‌شود.

**اصلاح/پذیرش:** ایمیل باید از Google تأیید شده باشد؛ حساب محلی با نقش پیش‌فرض `user` ایجاد/resolve می‌شود و نقش محلی موجود حفظ می‌گردد. تست `src/lib/auth.test.ts` هویت محلی، role پیش‌فرض و رد ایمیل تأییدنشده/کاربر غیرفعال را بررسی می‌کند. OAuth provider واقعی به دلیل نبود credential فعال آزموده نشد.

### 🟢 خطای دیدگاه به‌جای خطا به‌صورت «بدون دیدگاه» نشان داده می‌شد — اصلاح شد

**شواهد:** [`comments.ts:10`](../../src/lib/comments.ts#L10)، [`comments-section.tsx:60`](../../src/components/retro/comments-section.tsx#L60)، [`comments-section.tsx:173`](../../src/components/retro/comments-section.tsx#L173).

**محرک:** خطای شبکه، پاسخ غیرموفق API یا payload نامعتبر هنگام بارگیری نظرها.

**اثر:** کاربر فکر می‌کرد دیدگاهی وجود ندارد و برای بازبینی/تلاش دوباره راه روشنی نداشت.

**اصلاح/پذیرش:** parser خطا را از لیست خالی جدا می‌کند، آخرین فهرست موفق را نگه می‌دارد و حالت خطا/تلاش دوباره نشان می‌دهد. `src/lib/comments.test.ts` پاسخ موفق، خطا و شکل نامعتبر را می‌سنجد. مسیر مرورگری شبکهٔ قطع‌شونده نیازمند smoke واقعی است.

### 🟢 فیلتر سختی حرفه‌ای در دسترس نبود — اصلاح شد

**شواهد:** [`recipes-screen.tsx:33`](../../src/screens/recipes-screen.tsx#L33).

**محرک:** رسپی با سختی `professional` در داده بود، اما چیپ فیلتر فقط easy/medium/advanced را عرضه می‌کرد.

**اثر:** کاربر نمی‌توانست همهٔ رسپی‌های حرفه‌ای را از فیلتر رابط پیدا کند.

**اصلاح/پذیرش:** گزینهٔ professional به فهرست سختی‌ها اضافه شد؛ تست/مرور دادهٔ واقعی دسته‌بندی در staging هنوز لازم است.

## وضعیت فرضیه‌های گزارش قبلی

این جدول فقط دسته‌بندی بازبینی فعلی است؛ «وجود کد/تست» معادل پذیرش end-to-end نیست.

| فرضیهٔ قدیمی | وضعیت فعلی در workspace | محدودیت باقی‌مانده |
| --- | --- | --- |
| F01–F07: مالکیت variation، فیلدهای protected، صفحهٔ edit، session، unpublish و gate انتشار | اصلاح‌های مرتبط در route/repository فعلی و تست‌های API/publish/visibility دیده شد | آزمون role ماتریسی با DB و RSC در staging کامل نشده |
| F08–F09 و F13: dirty state، undo/redo و ذخیرهٔ ادیتور | لایهٔ snapshot/save-state/undo-stack و تست‌های واحد موجود و تغییرکرده‌اند | مرورگر با شبکهٔ کند، چند بخش و خروج هنگام save اجرا نشد |
| F10–F12: mode/servings در Cook و جرم Bread Builder | scaler، Cook و bread math اصلاح‌شده و تست‌های خالص هدفمند پاس شده‌اند | زنجیرهٔ DB row → mapper → browser با دادهٔ واقعی لازم است |
| F14–F15: rate limit و نقش ثبت‌نام | login rate limit در auth است؛ ثبت‌نام عمومی نقش `user` می‌سازد؛ توضیح stale repository اصلاح شد | rate limit حافظه‌ای بین چند نمونهٔ سرور مشترک نیست؛ اثر عملیاتی باید با استقرار واقعی سنجیده شود |
| F16–F18: rollup analytics و tier/grace | منطق analytics/tier در workspace تغییر کرده و تست‌های محاسباتی/handler موجودند | semantics رویداد دیررس، تکرار job و حجم بالا روی PostgreSQL staging آزموده نشد |
| F19: JSON-LD | serializer و آزمون‌های JSON-LD موجودند؛ تست‌های خالص اجرا شدند | validation Rich Results و rendered HTML زنده انجام نشد |
| F20 و F22: payload، عملکرد و عملیات | هنوز دادهٔ معتبر production/staging برای اندازه‌گیری، backup schedule یا restore drill ارائه نشده | این‌ها «حل‌شده» اعلام نمی‌شوند؛ baseline، job، header و recovery باید اثبات شوند |
| F21: PATCH پروفایل و handle | route/repository فعلی برای PATCH بررسی شده است | جدول integration و درخواست واقعی سرور اجرا نشده؛ نتیجه فقط کد-level است |
| F23–F24: Club و API سازنده | projection/gating و creator guards در کد و تست‌های متمرکز بازبینی شدند | Club غیرفعال بماند تا آزمون مهمان/مجاز در staging و پرداخت واقعی انجام شود |
| F25–F27: تغذیه، تایمر و RTL Cook | محاسبهٔ unknown ماکرو، timer elapsed time و direction در کد/تست‌های مرتبط وجود دارند | دستیابی مرورگری و صفحه‌خوان روی RTL/LTR آزموده نشد |

## Personas و walkthrough وظیفه‌محور

| Persona | walkthrough | شاهد موجود | شکست/گام بعدی |
| --- | --- | --- | --- |
| مهمان موبایل‌محور | خانه → جستجو/فیلتر → خانواده → variation → Cook → آماده‌سازی → شروع | لینک variation به Cook، visibility/publish gate و Cook tests | تست لمس، اندازهٔ صفحه و سرعت شبکه در مرورگر؛ نبود browser/server مانع شد |
| آشپز بازگشتی | ورود → ذخیره/علاقه‌مندی → مقیاس → ادامه Cook → دیدگاه | تست‌های API و state محاسبه؛ حالت خطای دیدگاه اکنون جداست | اجرای نشست واقعی و persistence پس از reload روی staging |
| نانوا/کاربر دقیق | انتخاب `bakers`/`standard`/`ratio` → تغییر serving/واحد → سنجش وزن نهایی | تست bread math، scaler و nutrition خالص | تطبیق یک رکورد DB واقعی با خروجی Cook و SEO |
| creator | ایجاد رسپی → upload رسانه → draft → ارسال → ویرایش پس از تأیید | تست wizard، مالکیت API، media scope و publish gate | شبکهٔ کند/ویرایش هم‌زمان، upload واقعی و بازبینی staff در staging |
| editor/staff | بازکردن صف → بررسی محتوا → رد/تأیید → انتشار | guard و publish gate در سطح route/helper | ترکیب نقش‌های واقعی و بازاعتباردهی cache پس از تغییر |
| Partner | ورود به صفحهٔ خصوصی → ویرایش دادهٔ خودش → آزمون pending/approved/disabled/stale | guard صفحه و API تست mock دارد | آزمون DB-backed، race با تعلیق شریک و cookie زنده |

این walkthroughها معیارهای وظیفه را روشن می‌کنند؛ مشاهدهٔ کاربر واقعی، تست کاربردپذیری و نرخ موفقیت هنوز انجام نشده است.

## بنچمارک الگوهای بیرونی

مراجع زیر صفحات رسمی محصول‌اند و برای الگوی قابلیت استفاده شده‌اند، نه ادعای رتبه‌بندی یا مقایسهٔ بازار.

| مرجع رسمی | الگوی قابل اقتباس | پیام برای BYTE |
| --- | --- | --- |
| [King Arthur Baking — رسپی نان](https://www.kingarthurbaking.com/recipes/classic-100-whole-wheat-bread-recipe) و [اپ](https://www.kingarthurbaking.com/app) | yield و زمان‌های روشن، واحدها و نکته‌های تخصصی کنار Bake Mode/تایمر | زمان آماده‌سازی/پخت/کل و واحدهای رسپی باید نزدیک تصمیم اصلی و یکدست باشند؛ baker’s percentage برای کاربر دقیق واضح بماند |
| [BBC Good Food — اپ](https://www.bbcgoodfood.com/get-good-food-app) | کشف رسپی، فیلتر، Cook Mode، collection، برنامهٔ غذا و shopping list | جست‌وجوی مواد، لیست خرید و meal planning فرصت آینده‌اند؛ به‌جای افزودن هم‌زمان، تقاضای هرکدام در پایلوت سنجیده شود |
| [America’s Test Kitchen — فرایند آزمون](https://cook.americastestkitchen.com/lp/ciw3sc) | توضیح method و چرایی نتیجه همراه فرایند آزمون تحریریه | نشان «تست‌شده» یا ادعای تکرارپذیری فقط با پروتکل، مسئول و ثبت آزمون واقعی |
| [Paprika](https://www.paprikaapp.com/) | چک‌لیست مواد، مرحلهٔ فعلی، نمایشگر روشن، تایمر و مقیاس servings | Cook Mode باید در یک دسترس‌پذیری کنار اجاق، مرحلهٔ فعال و مواد را برجسته نگه دارد؛ screen wake behavior محدود به پشتیبانی مرورگر است |

## اولویت‌های اصلاح و پذیرش

| اولویت | اقدام | Effort | معیار خاتمه |
| --- | --- | --- | --- |
| P0 | محیط staging و PostgreSQL مستقل را فراهم و baseline schema/migration را ثبت کنید | M | drift روشن، backup قابل‌خواندن و `migrate deploy` فقط در staging موفق |
| P0 | ماتریس صفحه/API نقش‌ها را با حساب‌های واقعی و ترکیب Partner اجرا کنید | L | guest/owner/non-owner/editor/staff/admin/disabled/stale با پاسخ مورد انتظار |
| P0 | smoke مرورگری مسیر guest، creator، reviewer و Cook را فارسی/انگلیسی و موبایل/دسکتاپ اجرا کنید | L | هیچ draft leak، افقی‌سرریز یا action گم‌شده؛ سناریوهای خطا ثبت شوند |
| P0 | build production را تا خروجی موفق یا خطای دقیق پیگیری کنید | M | artifact تولید شود و خطا با منبع مشخص حل/مستند گردد |
| P0 | restore drill را روی DB موقت جدا و job schedule را در staging اثبات کنید | M | بازیابی و اجرای job با log/زمان قابل مشاهده |
| P1 | سناریوی creator از ایجاد تا بازبینی، رد، اصلاح و انتشار را DB-backed اجرا کنید | L | مالکیت، approval و cache پس از هر گذار درست باشد |
| P1 | سنجش usability پنج task persona با کاربران واقعی انجام دهید | M | مشاهده و موانع ثبت شوند؛ نرخ و زمان تنها از دادهٔ واقعی گزارش شوند |
| P1 | زمان‌بندی رسپی، واحد، مقدار servings و وضعیت تغذیه را در UI و Cook استاندارد کنید | M | content schema و mapper و صفحه یک معنی را منتقل کنند |
| P2 | baseline bundle/query/cache/CWV روی staging بسازید | M | اندازه‌گیری سرد/گرم و routeها با روش بازتولید ذخیره شوند |
| P2 | نیاز به لیست خرید و برنامهٔ غذا را پس از پایلوت اولویت‌بندی کنید | M/L | تصمیم بر پایهٔ درخواست و task evidence؛ specification مستقل پیش از توسعه |

## پرسش‌های باز برای پذیرش نهایی

1. مالک staging، میزبان و دسترسی DB آزمایشی مستقل چه هستند؟ اطلاعات اتصال محرمانه بماند و در مستند وارد نشود.
2. کدام حساب‌ها واقعاً `editor`، legacy `staff`، `admin` و Partner هستند و چه کسی تغییر نقش را تأیید می‌کند؟
3. مسئول محتوایی که دستور را واقعاً می‌آزماید و معیار ثبت «تست‌شده» چه کسی است؟
4. آیا Partner و فروش در پایلوت اول فعال‌اند، یا فقط ثبت درخواست و مشاهدهٔ عمومی لازم است؟
5. بعد از دسترس‌پذیری staging، کدام پنج task persona را با کاربر واقعی مشاهده کنیم؟

## منابع کد اصلی

[مدل داده](../../prisma/schema.prisma) · [گارد پنل](../../src/lib/admin-guard.ts) · [گارد شریک](../../src/lib/partner-guard.ts) · [auth و session](../../src/lib/auth.ts) · [gate انتشار](../../src/lib/recipe-publish-gate.ts) · [فیلتر عمومی](../../src/lib/recipe-visibility.ts) · [عملیات لانچ](../LAUNCH-OPS.md) · [PRD](../PRD.fa.md) · [طرح کسب‌وکار](../BUSINESS-PLAN.fa.md).
