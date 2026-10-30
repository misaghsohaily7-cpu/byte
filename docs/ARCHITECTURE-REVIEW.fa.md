# معماری BYTE — snapshot تاریخی بررسی فنی

تاریخ snapshot: ۲۲ اکتبر ۲۰۲۶؛ به‌روزرسانی وضعیت عملیات: ۳۰ اکتبر ۲۰۲۶

> بخش‌های این snapshot، وضعیت کد در ۲۲ اکتبر را ثبت می‌کنند و منبع وضعیت اجرایی امروز نیستند. از ۳۰ اکتبر، توسعه و تست به Neon متصل شده‌اند و Compose و فایل env نمونهٔ Docker از مسیر Byte حذف شده‌اند. وضعیت کنونی در [DATABASE-DEPLOY](DATABASE-DEPLOY.md) و [PROJECT-INVENTORY](PROJECT-INVENTORY.fa.md) است.

این سند برای بررسی معماری از روی workspace فعلی تهیه شده است؛ تغییرات ثبت‌نشده هم جزو مبنا هستند و نسخهٔ مستقر روی سرور یا یک commit ثابت را نمایندگی نمی‌کند. توصیف ساختار با کد تطبیق داده شده، اما این کار ممیزی خط‌به‌خط تمام پروژه یا تأیید امنیت جامع نیست. در پیگیری ۲۲ اکتبر، هویت حساب از پوستهٔ سروری جدا، خواندن تکراری فهرست‌ها از دیتابیس حذف و payload کاتالوگ عمومی سبک‌تر شد؛ schema و دیتابیس تغییر نکردند.

منابع همراه: [Tech Stack و راه‌اندازی](TECH-STACK.fa.md)، [گزارش کارایی](PERFORMANCE-SCALING.fa.md)، [PRD](PRD.fa.md)، [طرح کسب‌وکار](BUSINESS-PLAN.fa.md). سند حاضر برای توضیح معماری فعلی بر توصیف‌های تاریخی این اسناد مقدم است؛ در اختلاف، کد مرجع نهایی است.

## ۱. نام و شکل معماری

BYTE یک **برنامهٔ وب یکپارچه با ساختار ماژولار** روی Next.js App Router است. فرانت، صفحات سروری، API و پنل‌ها در یک مخزن و یک واحد قابل‌استقرار هستند. تفکیک دامنه‌ها در پوشه‌ها و توابع انجام شده است؛ سرویس‌های مستقل شبکه‌ای برای هر دامنه وجود ندارند.

این پروژه معماری microservice نیست. همچنین به‌دلیل دسترسی مستقیم بعضی صفحه‌ها و Route Handlerها به Prisma و متمرکزبودن بخش بزرگی از خواندن محتوا در `src/data/index.ts`، نباید آن را اجرای کامل Clean Architecture با مرزهای سخت معرفی کرد.

```mermaid
flowchart TD
  Browser[مرورگر: React و Context] --> Web[Next.js: صفحات سروری و Route Handlers]
  Web --> Access[احراز هویت، نقش، مالکیت و اعتبارسنجی]
  Web --> Read[لایه خواندن و mapperهای محتوا]
  Access --> Repos[Repositoryها و منطق دامنه]
  Read --> Prisma[Prisma Client]
  Repos --> Prisma
  Prisma --> DB[(PostgreSQL)]
  Read --> Cache[Next Data Cache و snapshot سطح دسترسی]
  Cache --> Browser
  Repos --> Invalid[ابطال کش پس از تغییر محتوا]
  Jobs[اسکریپت تجمیع آمار و tier] --> Prisma
  Web --> Files[فایل‌های محلی رسانه]
```

## ۲. فناوری‌ها و واحد استقرار

| بخش | فناوری ثبت‌شده در package.json | مسئولیت |
|---|---|---|
| چارچوب | Next.js `^16.1.1` | SSR، RSC، routing، API و build |
| رابط | React/React DOM `^19.0.0` | رندر و تعاملات |
| زبان | TypeScript `^5` | قراردادهای داخلی و بررسی نوع |
| استایل | Tailwind CSS `^4`، Radix UI | طراحی مشترک و کنترل‌های تعاملی |
| آیکن/حرکت | Lucide `^0.525.0`، CSS و Web Animations API | آیکن خطی و حرکت بومی مرورگر؛ Crumb پیکسلی باقی است |
| اعتبارسنجی | Zod `^4.0.2` | اعتبارسنجی ورودی و JSON دامنه |
| ORM | Prisma/Client `6.12.0` | query، مدل داده و migration |
| DB در snapshot | PostgreSQL؛ Compose محلی `postgres:16-alpine` (دیگر در مخزن نیست) | داده‌های پایدار برنامه |
| احراز هویت | NextAuth `^4.24.11`، bcryptjs | JWT، Credentials و Google اختیاری |
| آزمون | Vitest `^5.0.0`، ESLint `^9` | تست و بررسی کد |
| اجرا | Bun و برخی اسکریپت‌های Node | مدیریت وابستگی، build و job |

این اعداد محدودهٔ وابستگی‌اند؛ برای بازتولید نسخه‌ها باید lockfile و runtime یکسان باشند. وجود Zustand در dependencies به معنی آن نیست که state اصلی سایت با Zustand مدیریت می‌شود؛ Context و hookها بخش اصلی این مسئولیت را دارند.

خروجی Next با `output: standalone` ساخته می‌شود. `scripts/copy-standalone-assets.mjs` فایل‌های static و public را برای خروجی پیش‌فرض بسته‌بندی می‌کند. در snapshot آن زمان PostgreSQL در Compose جدا از فرایند Next اجرا می‌شد؛ مسیر فعلی از Neon استفاده می‌کند.

منابع زمان snapshot: [package.json](../package.json)، [next.config.ts](../next.config.ts). راهنمای فعلی عملیات دیتابیس در [DATABASE-DEPLOY](DATABASE-DEPLOY.md) است.

## ۳. نقشهٔ پوشه‌ها و مرز مسئولیت

| مسیر | نقش |
|---|---|
| `src/app` | مسیرها، layoutها، صفحات سروری و APIها |
| `src/app/(site)` | پوسته و صفحات عمومی، حساب و پیش‌نمایش‌های مربوط |
| `src/app/(cook)` | پوستهٔ مستقل Cook/Bake/Brew/Mix بدون هدر و فوتر عمومی |
| `src/app/admin` | پنل مدیریت و فضای سازندهٔ محتوا |
| `src/app/partner` | درخواست همکاری و پنل شریک تجاری |
| `src/app/api` | endpointهای مدیریت، حساب، auth، پرداخت و آمار |
| `src/screens` | نمایش‌های تعاملی عمومی؛ عمدتاً Client Component |
| `src/components` | اجزای مشترک برند، فرم، کارت، layout و UI |
| `src/context` | زبان، علاقه‌مندی، سبد و state مشترک کلاینت |
| `src/data/index.ts` | query و mapper سروری محتوای عمومی و snapshot |
| `src/data/types.ts` | مدل دادهٔ قابل‌مصرف در رابط |
| `src/data/shared.ts` | helperهای مشترک بدون Prisma |
| `src/data/client.tsx` | Context و hook مصرف محتوا |
| `src/data/content-reader.ts` | getterها، ایندکس lookup و جستجوی کلاینت |
| `src/lib/repositories` | دسترسی داده و عملیات دامنه؛ مرز انحصاری همهٔ queryها نیست |
| `src/lib/schemas` | اعتبارسنجی JSON محتوایی |
| `src/lib/cook` | مقیاس مواد، حالت راهنما، زمان و لینک‌ها |
| `prisma` | schema، migrationها، seed و ابزارهای داده |
| `scripts` | job و ابزارهای عملیاتی |
| `docs` | اسناد محصول، عملیات و معماری |

## ۴. چرخهٔ نمایش صفحه و snapshot

### خواندن اولیه

۱. درخواست وارد `src/proxy.ts` می‌شود؛ شناسهٔ درخواست و هدرهای امنیتی اضافه می‌شوند. هدایت نقش‌ها در proxy برای تجربهٔ کاربری است؛ جای guard زنده را نمی‌گیرد.
۲. layout/صفحهٔ سروری داده را می‌خواند. `buildSiteSnapshot()` وضعیت Club را بررسی می‌کند و در صورت فعال‌بودن، سطح دسترسی viewer را از سرور می‌گیرد.
۳. `buildContentSnapshot()` محتوای عمومی را از PostgreSQL می‌خواند و شکل دیتابیس را به مدل رابط تبدیل می‌کند. یک builder می‌تواند چند query و چند query رابطه‌ای ایجاد کند؛ «یک snapshot» به معنی «یک SQL» نیست.
۴. `catalogSnapshot()` مراحل، یادداشت حرفه‌ای و محتوای تحریریه‌ای جزئیات رسپی‌ها، متن کامل و نکته‌های مقاله‌ها، و گالری و توضیح تکمیلی محصول را از کاتالوگ ارسالی پوستهٔ عمومی حذف می‌کند. فرمول و شناسهٔ مواد برای فیلترها، شمارنده‌ها و سازگاری صفحه‌ها حفظ می‌شوند. صفحهٔ هر رسپی/مقاله/محصول فقط دادهٔ کامل همان مورد را در provider داخلی می‌گیرد؛ برآورد زمان مطالعه و جست‌وجوی متن مقاله و رسپی روی سرور حفظ شده است.
۵. `ContentProvider` داده را در React Context همان درخت قرار می‌دهد. `useContent()` reader مناسب را برمی‌گرداند؛ دیگر متغیر سراسری مشترک برای snapshot فرانت وجود ندارد.
۶. reader برای دسته، ماده، تگ، رسپی، مقاله و محصول Map دارد. متن ایندکس جستجو هنگام اولین استفاده ساخته و برای همان reader نگه‌داری می‌شود.
۷. صفحهٔ خانواده/variation با `RecipeContentProvider` فقط خانوادهٔ انتخابی را با جزئیات کامل مراحل در Context داخلی جایگزین می‌کند. provider داخلی دادهٔ خواهر یا والد را عوض نمی‌کند.

**snapshot یک DTO تجمیعی برای نمایش است، نه backup یا transaction snapshot دیتابیس.** queryهای موازی builder به‌خودی‌خود تضمین نمی‌کنند همهٔ جدول‌ها دقیقاً در یک لحظهٔ تراکنشی خوانده شوند.

منابع: [layout عمومی](../src/app/(site)/layout.tsx)، [builder سطح دسترسی](../src/lib/site-content.ts)، [mapper و query](../src/data/index.ts)، [Context](../src/data/client.tsx)، [reader](../src/data/content-reader.ts)، [کاتالوگ سبک‌تر](../src/data/catalog-snapshot.ts).

### جستجو و فیلتر

facets رسپی و مقاله فعلاً عمدتاً روی دادهٔ موجود در کلاینت اجرا می‌شوند. URL پارامترهای انتخاب را حفظ می‌کند؛ وجود پارامتر در URL به معنی اجرای facet در PostgreSQL نیست. متن جست‌وجوی `/recipes?q=` و `/log?q=` و جست‌وجوی سراسری روی snapshot کامل سرور انجام می‌شود؛ متن‌های جزئیات به مسیرهای فهرست ارسال نمی‌شوند. فیلترهای مواد، تگ، دسته، زمان و دشواری در فهرست رسپی هنوز روی کلاینت هستند و به همین دلیل فرمول و دادهٔ facet باقی مانده‌اند.

این مدل برای کاتالوگ کوچک ساده و تعاملی است، اما هزینهٔ ارسال و پردازش با رشد محتوا افزایش می‌یابد. ایندکس Map و ایندکس متن در reader، جایگزین full-text search یا ایندکس دیتابیس نیستند. انتقال به query محدود و صفحه‌بندی سمت سرور هنوز انجام نشده است.

منابع: [فیلترهای مشترک](../src/lib/public-content-filters.ts)، [رسپی‌ها](../src/screens/recipes-screen.tsx)، [مقاله‌ها](../src/screens/log-screen.tsx)، [جستجو](../src/screens/search-screen.tsx).

## ۵. state مرورگر، زبان و طراحی

- providerهای ریشه شامل Session، Theme، Language، Favorites، Cart و کنترل تکمیل نام کاربری هستند.
- علاقه‌مندی مهمان در localStorage نگه‌داری می‌شود و برای کاربر واردشده از API حساب با دادهٔ سرور همگام می‌شود.
- سبد در Context/store مرورگر و localStorage نگه‌داری می‌شود؛ این داده به‌تنهایی سفارش تأییدشده یا موجودی رزروشده نیست.
- زبان و پوسته در کلاینت مدیریت می‌شوند؛ متن‌ها و فیلدهای فارسی/انگلیسی در مدل محتوا وجود دارند. این ساختار برابر با URL مجزای locale برای تمام صفحات نیست.
- Tailwind، توکن‌های CSS و اجزای مشترک پایهٔ طراحی‌اند؛ وجود این پایه به معنی حذف تمام کلاس‌های موردی از screenها نیست.
- MotionRoot ورود هیرو را با Web Animations API و ورود بخش‌ها را با IntersectionObserver اجرا می‌کند؛ کاهش حرکت سیستم رعایت می‌شود و هنگام تغییر مسیر، انیمیشن‌ها و observer پاک می‌شوند. محتوا در مرورگر فاقد این امکانات قابل مشاهده باقی می‌ماند.

منابع: [providerها](../src/components/system/providers.tsx)، [علاقه‌مندی](../src/context/favorites-context.tsx)، [سبد](../src/context/cart-context.tsx)، [زبان](../src/context/language-context.tsx)، [حرکت](../src/components/motion/motion-root.tsx).

## ۶. مدل داده و روابط اصلی

| دامنه | مدل‌ها | رابطه و مسئولیت |
|---|---|---|
| حساب | User، Favorite، SavedFormula، Comment | هویت، ذخیره‌ها و مشارکت |
| طبقه‌بندی | Vertical، Category، Tag | دنیا، دسته و تگ؛ Category ساختار سلسله‌مراتبی دارد |
| رسپی | Recipe → RecipeVariation → FormulaItem → Ingredient | خانواده، نسخهٔ فنی و رجیستری مواد |
| مقاله | Article | محتوای تحریریه و ارجاع به محتوای مرتبط |
| مجموعه | ContentPlaylist → ContentPlaylistItem | ترتیب لینک رسپی‌ها و مقاله‌ها |
| محصول/همکاری | Product، ProductVariant، Partner | محصول، نسخهٔ محصول و رابطهٔ تجاری |
| Club | MembershipPlan، Subscription، Payment | پلن، دسترسی زمانی و سوابق پرداخت |
| عملیات | Setting، Media، PageView، PageViewDaily | تنظیم، رسانه، بازدید خام و تجمیعی |

اطلاعات اصلی در PostgreSQL است. برخی آرایه‌ها و داده‌های محتوایی—متن، مراحل، نکته‌ها، ارتباط‌های slug و پروفایل‌های تخصصی—در ستون JSON ذخیره می‌شوند. FormulaItem رابطه‌ای است. JSON انعطاف ایجاد می‌کند، اما همهٔ قیدهای آن با foreign key دیتابیس تضمین نمی‌شوند؛ اعتبارسنجی، mapper و تست اهمیت دارند. برخی ارجاع‌ها به slug هستند و تغییر slug باید با ارتباط‌های وابسته بررسی شود.

نام‌گذاری DB معمولاً camelCase و مدل public اغلب snake_case است. TypeScript تضمین runtime روی JSON ذخیره‌شده نمی‌دهد؛ schemaهای Zod و mapperها این مرز را پوشش می‌دهند.

منبع اصلی: [Prisma schema](../prisma/schema.prisma)، [مدل رابط](../src/data/types.ts)، [schema محتوایی](../src/lib/schemas/content-json.ts).

## ۷. محاسبات و چهار حالت راهنما

سه حالت اندازه‌گیری وجود دارد: `bakers` برای درصد نسبت به آرد، `standard` برای مقدار و واحد مطلق و `ratio` برای نسبت. فیلد تاریخی `bakersPct` در همهٔ modeها نباید درصد نانوایی تفسیر شود. واحدها و چگالی در تبدیل حجم/وزن و محاسبهٔ تغذیه مؤثرند؛ مقدار نامعلوم نباید صفر واقعی فرض شود.

Cook برای cooking/health، Bake برای bakery/pastry، Brew برای coffee و Mix برای drinks انتخاب پیش‌فرض است. حالت ناشناخته Cook می‌شود. تغییر دستی به سازگاری داده وابسته است. URL حالت و variation را حمل می‌کند و خروج به همان نسخه برمی‌گردد. مسیر قدیمی cook با قواعد سازگاری هدایت می‌شود.

پوسته، مقیاس، چک‌لیست و موتور تایمر مشترک‌اند؛ اطلاعات تخصصی برحسب mode نمایش داده می‌شوند. زمان دقیق `duration_seconds` و قرارداد قدیمی `timer_min` پشتیبانی می‌شوند. دادهٔ مراحل در JSON موجود است؛ ساخت modeها نیازمند جدول جدا نبوده است. راهنمای پخت به کل کاتالوگ در مرورگر نیاز ندارد و رجیستری مواد variation انتخابی را دریافت می‌کند.

منابع: [نگاشت و لینک](../src/lib/cook/guided-mode.ts)، [صفحه مشترک](../src/app/(cook)/recipes/[slug]/guided-mode-page.tsx)، [رابط راهنما](../src/app/(cook)/recipes/[slug]/cook/cook-screen.tsx)، [scaler](../src/lib/cook/scaler.ts)، [واحد](../src/lib/units.ts)، [تغذیه](../src/lib/recipe-nutrition.ts).

## ۸. احراز هویت و مجوزها

NextAuth از JWT و Credentials استفاده می‌کند؛ Google اختیاری است. ورود با ایمیل یا username از نام نمایشی و slug نویسنده جداست. username برای حساب‌های قدیمی nullable است و هویت عمومی نیز کاربرد دارد. رمز به‌صورت hash نگه‌داری می‌شود.

در مسیرهای حساس، JWT فقط هویت اولیه می‌دهد؛ نقش زنده، فعال‌بودن حساب و تطبیق sessionVersion در guard بررسی می‌شوند. تغییر رمز/ابطال نشست نباید با JWT قدیمی دور زده شود. تکمیل username برای حساب‌های مشمول نیز guard دارد.

| جایگاه | الگوی دسترسی |
|---|---|
| مهمان | محتوای عمومی منتشرشده و ابزارهای عمومی |
| user | امکانات خصوصی حساب خود |
| influencer | مسیر تولید محتوا با بررسی مالکیت |
| editor و staff قدیمی | عملیات پنل محتوایی طبق guard مربوط |
| admin | مدیریت ممتاز، از جمله عملیات مختص admin |
| Partner | رابطهٔ جدا با User و status مستقل؛ نوشتن نیازمند تأیید Partner |

مدل نقش‌ها ماتریس قابلیت است؛ Partner یک پله در roleهای User نیست. `role` در schema رشته است و همهٔ سیاست‌ها از enum دیتابیس نمی‌آیند. منو یا redirect نقش مجوز قطعی API محسوب نمی‌شود. هر endpoint باید guard مناسب خودش را داشته باشد.

منابع: [auth](../src/lib/auth.ts)، [guard ادمین](../src/lib/admin-guard.ts)، [guard حساب](../src/lib/me-guard.ts)، [guard شریک](../src/lib/partner-guard.ts)، [سیاست کاربران](../src/lib/repositories/users.ts).

## ۹. نوشتن محتوا، انتشار و Club

جریان معمول نوشتن: درخواست API ← guard زنده و مالکیت ← اعتبارسنجی ورودی ← repository/Prisma ← ابطال کش ← پاسخ و به‌روزرسانی UI. همهٔ endpointها الزاماً abstraction یکسان ندارند؛ بعضی مستقیماً Prisma را صدا می‌زنند و این موضوع باید در بازبینی بررسی شود.

انتشار عمومی فقط موضوع نمایش دکمه نیست: وضعیت انتشار، approval، وضعیت شریک و نسخه‌های عمومی در query و projection مؤثرند. draft/preview مسیر متفاوت و سیاست no-store/noindex دارد. noindex به‌تنهایی حفاظت دسترسی نیست.

Club از تنظیم DB و viewer سروری استفاده می‌کند. دسترسی از admin یا عضویت معتبر تعیین می‌شود؛ projection برای کاربر فاقد دسترسی متن مراحل/یادداشت‌های قفل‌شده را پیش از ارسال پاک یا جایگزین می‌کند. مخفی‌کردن CSS مبنای حفاظت نیست. SEO باید projection مناسب مهمان داشته باشد. پوشش همهٔ خروجی‌ها نیازمند آزمون مستقل است.

پرداخت interface و registry جدا دارد، ولی registry فعلی فقط MockProvider را ثبت کرده است. وجود مدل Payment یا نام zarinpal در تنظیمات به معنی اتصال عملی درگاه نیست. فروشگاه موجود را نباید بدون پذیرش عملیاتی، سامانهٔ کامل سفارش/پرداخت/انبار/ارسال معرفی کرد.

منابع: [انتشار](../src/lib/recipe-publish-gate.ts)، [visibility](../src/lib/recipe-visibility.ts)، [membership](../src/lib/membership.ts)، [پرداخت](../src/lib/payments/index.ts)، [preview](../src/lib/preview-guard.ts).

## ۱۰. کش، رندر و سازگاری داده

| لایه | رفتار فعلی | محدودیت |
|---|---|---|
| React cache | اشتراک نتیجهٔ builder در یک رندر سروری | کش مشترک میان کاربران/سرورها نیست |
| Next Data Cache | snapshot با revalidate=60 و tag مشترک | هنوز یک کاتالوگ بزرگ است |
| کلید دسترسی | public / locked / unlocked | اطلاعات حساب نباید وارد این بسته شود |
| Context و Map | داده و lookup مستقل در درخت UI | اندازهٔ کاتالوگ همچنان هزینهٔ مرورگر دارد |
| هویت هدر | بعد از hydration از endpoint خصوصی و `no-store` خوانده می‌شود | CDN/HTML cache باید با build و هاست واقعی تأیید شود |
| دادهٔ فهرست | `/recipes` و `/log` از snapshot مشترک layout استفاده می‌کنند؛ تطبیق متن روی سرور انجام می‌شود | facets هنوز کل کاتالوگ و فرمول مواد را به کلاینت می‌فرستند |
| شاخص کالری | محاسبهٔ عمومی با Data Cache و همان tag محتوا cache می‌شود | cache توزیع‌شده به زیرساخت منتخب وابسته است |
| invalidation | tag snapshot و sweep مسیرها بعد از تغییر محتوا | ابطال گسترده است؛ تفکیک entity-level کامل نشده |
| ذخیره محدود رسپی | مسیرهای خود رسپی از helper جدا | پوشش همهٔ تغییرها و projectionها باید آزموده شود |

**کش داده با کش کامل HTML فرق دارد.** `PublicShell` دیگر `resolveAccount()` را روی سرور اجرا نمی‌کند. هدر پس از احراز نشست در مرورگر `/api/me/navigation` را با `no-store` می‌خواند؛ پاسخ آن خصوصی است و وارد snapshot محتوا نمی‌شود. این تغییر وابستگی صریح پوسته به نشست سروری را برمی‌دارد، اما cache شدن HTML کامل باید با خروجی build و پیکربندی میزبانی بررسی شود.

در چند instance باید محل نگه‌داری و هماهنگی Data Cache و invalidation مشخص شود؛ صرف استفاده از Next cache اثبات کش توزیع‌شدهٔ مشترک نیست. همچنین snapshot کش‌شدهٔ عضو نباید با حساب شخصی، سفارش یا ذخیره‌های او مخلوط شود.

منابع: [PublicShell](../src/components/layout/public-shell.tsx)، [account](../src/lib/account.ts)، [کش](../src/lib/site-content.ts)، [ابطال](../src/lib/revalidate-content.ts).

## ۱۱. دیتابیس، اتصال‌ها و اجرای محلی

Prisma Client در `src/lib/db.ts` ساخته می‌شود. در توسعه instance در globalThis نگه‌داری می‌شود تا HMR اتصال‌های اضافی نسازد. pool داخل هر فرایند است؛ با افزایش instance یا worker، مجموع poolها افزایش می‌یابد.

اگر URL مقدار صریح `connection_limit` نداشته باشد، helper فعلی سقف پیش‌فرض ۵ را اضافه می‌کند. `BYTE_DB_CONNECTION_LIMIT` قابل تنظیم است و URL صریح اولویت دارد. این عدد تضمین کارایی بهینهٔ هر سرور نیست؛ یک بودجهٔ محافظه‌کارانه است. workerهای build با `experimental.cpus=2` محدود شده‌اند.

در snapshot آن زمان Compose دیتابیس محلی پورت را به loopback محدود می‌کرد، healthcheck و restart policy داشت و volume خارجی `byte-pgdata` را انتظار داشت. این فایل دیگر در مخزن نیست؛ برنامه و هر محیط دیتابیس همچنان مستقل‌اند و migration هر محیط باید جدا بررسی شود.

مجموع اتصال‌های برنامه، workerها، jobها و ابزارهای مدیریتی باید زیر سقف عملی PostgreSQL بماند. PgBouncer یا سرویس pooler مستقل در این بررسی به‌عنوان سرویس فعال تأیید نشده است؛ وجود توضیح pooled در schema اثبات نصب آن نیست.

منابع: [DB](../src/lib/db.ts)، [pool](../src/lib/db-pool.ts)، [migrationها](../prisma/migrations). Compose یادشده در snapshot حذف شده است.

## ۱۲. رسانه، SEO، آمار و عملیات

- رسانه در `public/uploads` ذخیره می‌شود و مدل Media اطلاعاتش را نگه می‌دارد؛ اعتبارسنجی نوع/اندازه و محتوای فایل helper دارد. این ذخیره نیازمند volume پایدار و backup است. چند instance بدون ذخیرهٔ مشترک ممکن است به فایل یکسان دسترسی نداشته باشند. object storage فعال تأیید نشده است.
- metadata، canonical، sitemap، robots و JSON-LD در کد وجود دارند. serializer از قرارگرفتن مستقیم کاراکترهای خطرناک در script جلوگیری می‌کند. صحت فنی JSON-LD برابر با تضمین رتبهٔ SEO نیست.
- آمار خام و تجمیعی در PostgreSQL نگه‌داری می‌شوند. اسکریپت تجمیع analytics و محاسبهٔ tier وجود دارد؛ زمان‌بندی خارجی، هشدار و نتیجهٔ اجرای production باید جدا اثبات شوند.
- محدودکننده‌های حافظه‌ای در پروژه وجود دارند؛ شمارندهٔ هر فرایند با فرایندهای دیگر خودکار مشترک نیست. برای چند instance، محدودیت ورود/آمار باید از نظر اشتراک و اعتماد به IP پشت proxy بررسی شود.
- request-id و ابزار logger وجود دارند؛ این به معنی رصد کامل توزیع‌شده، داشبورد latency یا error tracking فعال نیست.
- health endpoint وضعیت دسترسی DB را بررسی می‌کند؛ جای آزمون کامل محصول نیست.

منابع: [upload](../src/app/api/admin/upload/route.ts)، [اعتبارسنجی رسانه](../src/lib/upload/validate.ts)، [JSON-LD](../src/lib/seo/jsonld.ts)، [rate limit](../src/lib/rate-limit.ts)، [logger](../src/lib/logger.ts)، [job آمار](../scripts/aggregate-analytics.mjs)، [job tier](../scripts/calculate-tiers.mjs)، [بکاپ](BACKUP.md).

## ۱۳. شواهد فعلی و چیزهایی که اثبات نشده‌اند

در کار قبلی ۲۱ اکتبر، build تولیدی ایزوله پس از محدودکردن pool/worker موفق شد و مرحلهٔ تولید ۲۱۷ صفحه را گذراند. اجرای اولیه با ۱۱ worker خطای too many clients داشت. برای build آزمایشی ANALYTICS_SALT موقت در محیط همان فرایند استفاده شد؛ این یک تنظیم پایدار production یا استقرار عمومی نبود.

۹۰ تست مرتبط در ۱۳ فایل موفق گزارش شدند و بررسی TypeScript/ESLint بخش‌های تغییرکرده گذشت. این اعداد نتیجهٔ کل تست‌های پروژه یا ممیزی جامع امنیت نیستند. هفت مسیر در سرور production محلی، در ۲۱ GET ترتیبی پاسخ ۲۰۰ دادند؛ اعداد دقیق در گزارش کارایی است. محیط آزمایش مستقل از DB اصلی محلی نبود و آزمون نوشتنی/بار انجام نشد.

در پیگیری ۲۲ اکتبر، صفحه‌های `/recipes` و `/log` از همان snapshot سطح دسترسی layout برای JSON-LD استفاده می‌کنند و query کامل تکراری رسپی/مقاله ندارند. شاخص کالری با TTL شصت‌ثانیه‌ای و tag محتوای عمومی cache می‌شود؛ تغییر رسپی و مواد از همان مسیر invalidation آن را تازه می‌کند. payload عمومی رسپی/مقاله/محصول برای فهرست‌ها کوچک‌تر شد، queryهای تکراری خانه حذف شدند و متن جستجوی رسپی در سرور تطبیق می‌شود. پس از این تغییر، TypeScript و ESLint فایل‌های مرتبط موفق شدند و پنج مجموعهٔ تست با ۱۹ تست موفق شدند. build ایزوله با Webpack هنگام ساخت پوشهٔ route در Windows به `EPERM` متوقف شد؛ artifact نهایی تأیید نشده است. مرورگر و میزبان نهایی بررسی نشدند. ظرفیت ۱۰هزار کاربر، Core Web Vitals واقعی، پرداخت زنده، بازیابی خارج از میزبان و سازگاری اجرای چند instance هنوز تأیید نشده‌اند. مشخصات میزبان نهایی هنوز انتخاب نشده است.

## ۱۴. نقاط قوت، بدهی‌ها و مسیر رشد

پایه‌های مناسب: TypeScript و validation، مدل رابطه‌ای مرکزی، جداسازی پوستهٔ راهنما، guard زنده و بررسی مالکیت، interface پرداخت، helperهای محاسبات، Context مستقل و مجموعهٔ تست.

بدهی‌های مهم فعلی:

1. builder سرور هنوز کل کاتالوگ را می‌خواند؛ حذف مراحل از payload، این وابستگی سرور را حذف نکرده است.
2. محتوای غنی جزئیات رسپی، مقاله و محصول از snapshot عمومی حذف شده؛ فرمول رسپی هنوز برای فیلتر مواد به کاتالوگ مرورگر می‌رود و با رشد کاتالوگ payload را افزایش می‌دهد.
3. جست‌وجوی متن رسپی و مقاله در سرور انجام می‌شود، اما facets و صفحه‌بندی فهرست هنوز به کل snapshot وابسته‌اند و query محدود در DB نیستند.
4. invalidation گسترده است و کش entity-level و هماهنگی چند instance کامل نیست.
5. uploadهای ادمین، رسانه و شریک از adapter واحد می‌گذرند و محدودکننده‌های حافظه‌ای برای کلیدهای زیاد سقف دارند؛ storage و rate limit همچنان process/local هستند و برای چند instance به provider مشترک نیاز دارند.
6. jobهای تجمیع آمار و tier در یک فرایند Node و با transaction اجرا می‌شوند؛ queryهای تجمیع‌شان گروهی و در برابر اجرای هم‌زمان محافظت شده‌اند. اما صف پایدار، scheduler، هشدار شکست و تأیید اجرای production هنوز وجود ندارد.
7. مرز repository/data/API یکنواخت و اجباری نیست؛ index سروری مسئولیت‌های زیادی دارد.
8. بعضی نام‌های legacy، قراردادهای JSON و رابطه‌های slug نیازمند مراقبت و تست‌اند.

مسیر پیشنهادی رشد: حفظ برنامهٔ یکپارچهٔ ماژولار، API/queryهای صفحه‌بندی‌شده برای فهرست و جستجو، DTO جدا برای کارت و جزئیات، کش entity-level، جداسازی حساب از پوستهٔ عمومی قابل‌کش، سپس storage مشترک، cache/rate-limit مشترک و پردازش پس‌زمینهٔ پایدار بر اساس اندازه‌گیری. افزودن microservice صرفاً برای عنوان «future-proof» لازم نیست؛ مرز روشن و امکان تعویض اجزا ارزش بیشتری دارد. این بخش برنامهٔ پیشنهادی است و پیاده‌شده فرض نشود.

## ۱۵. درخواست مشخص از بررسی‌کننده

برای review، کل مخزن در یک commit مشخص به‌همراه lockfile و همین سند ارائه شود؛ `.env`، backup، فایل کاربران و اطلاعات ورود ارسال نشود. تنظیمات لازم از env.example معرفی شوند.

بررسی‌کننده برای هر یافته فایل/خط، سناریو، اثر، شدت، پیشنهاد و آزمون پذیرش ارائه کند و این موارد را پوشش دهد:

- آیا مرز DB → mapper → public DTO → RSC → UI محتوای خصوصی را نشت می‌دهد؟
- آیا page و API برای هر نقش، مالکیت، Partner status و نشست باطل یک سیاست دارند؟
- آیا تغییر نقش، عضویت، انتشار و حذف محتوا کش و تمام projectionها را درست به‌روز می‌کند؟
- آیا mapperها، mode، واحد، servings، nutrition و SEO یک معنای واحد دارند؟
- آیا نوشتن‌های چندمرحله‌ای و پرداخت/rollup در برابر retry، هم‌زمانی و شکست میانی درست‌اند؟
- آیا queryها، ایندکس‌ها، pagination و مجموع poolها با حجم نماینده مناسب‌اند؟
- چه بخش‌هایی واقعاً قابل cache عمومی‌اند و مرز دادهٔ شخصی کجاست؟
- آیا storage، rate limit، job و invalidation در چند instance صحیح می‌مانند؟
- آیا UI در موبایل، RTL/LTR، صفحه‌کلید، شبکهٔ کند و خطا رفتار قابل‌اعتماد دارد؟
- چه شواهد staging، restore، مانیتورینگ و تست بار برای پذیرش عرضه کم است؟

توصیف دقیق برای شروع review: «BYTE یک Next.js modular monolith با PostgreSQL/Prisma، RSC و Client Screens، public snapshot کش‌شده و مجوزهای زندهٔ سروری است؛ تفکیک دادهٔ هر مسیر و آمادگی چند instance هنوز کامل نیست.»

## پیگیری فنی بعد از گزارش پایه

فونت‌های Space Grotesk، IBM Plex Mono، Vazirmatn و Press Start 2P به WOFF2های محلی منتقل شدند؛ دیگر `next/font/google` در layout استفاده نمی‌شود. build Webpack پس از این تغییر از مرحلهٔ فونت گذشت اما هنگام ساخت پوشهٔ route خروجی به `EPERM` ویندوز برخورد کرد؛ artifact تولیدی هنوز تأیید نشده است.

`aggregate-analytics.mjs` آمار روزهای کامل را با SQL گروه‌بندی و به‌صورت دسته‌ای upsert می‌کند. transaction advisory lock از rollup هم‌زمان جلوگیری می‌کند و خطاهای serialization/deadlock تعداد محدودی retry می‌شوند. `calculate-tiers.mjs` به group query و bulk update تبدیل شد و فقط بازدید خام امروز را به rollupهای روزانه می‌افزاید؛ overlap قبلی باعث دوباره‌شماری می‌شد. آستانه‌های tier و مهلت ۳۰روزه دست‌نخورده‌اند. منطق خالص تست شده، اما integration با PostgreSQL و زمان‌بندی production نیازمند محیط جداگانه است.

در تست سراسری، بخش‌های نیازمند PostgreSQL در این محیط به `localhost:5432` دسترسی نداشتند؛ بنابراین نتیجهٔ آن‌ها قابل‌قبول یا رد تلقی نمی‌شود. تست‌های مستقل مرتبط با این پیگیری و TypeScript موفق‌اند. build با Webpack از دانلود فونت خارجی عبور کرد ولی به `EPERM` در مسیر خروجی برخورد کرد؛ Turbopack نیز در مرحلهٔ compile متوقف ماند.
