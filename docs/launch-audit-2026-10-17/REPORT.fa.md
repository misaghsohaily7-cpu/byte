# بررسی آمادگی لانچ BYTE

تاریخ: ۲۰۲۶-۱۰-۱۷ · مبنای کد: `f10353a` · هدف: لانچ عمومی و ورود اولین اینفلوئنسرها

> **گزارش تاریخی:** این سند snapshot کد `f10353a` در ۱۷ اکتبر ۲۰۲۶ است و وضعیت workspace فعلی را نشان نمی‌دهد. یافته‌ها و شمار تست‌های این سند نباید به‌عنوان وضعیت امروز نقل شوند. برای وضعیت بازبینی‌شده، اصلاح‌ها، تست‌ها و محدودیت staging به [گزارش ممیزی ۲۰ اکتبر](../launch-audit-2026-10-20/REPORT.fa.md) مراجعه کنید.

## خلاصه اجرایی

**این نسخه برای لانچ عمومی آماده نیست.** مانع اصلی تعداد قابلیت‌های ناتمام نیست؛ چند مرز امنیتی و تضمین پایه صحت داده شکسته است. اینفلوئنسر می‌تواند از PATCH رسپی خودش، variation متعلق به رسپی دیگری را تغییر دهد؛ مسیر قدیمی ویرایش، `published` و `authorId` را از همان کاربر می‌پذیرد؛ صفحه قدیمی variation کنترل مالکیت ندارد؛ و session باطل‌شده می‌تواند با update نسخه تازه بگیرد. در مسیر عمومی نیز variation پیش‌نویس از خواندن داده حذف نمی‌شود. این‌ها یافته‌های مشخص کد هستند و به migrationهای اعمال‌نشده نسبت داده نشده‌اند.

صحت تجربه اصلی محصول هم نیاز به اصلاح دارد. unpublish منطق معکوس دارد؛ Cook Mode مقدار پیش‌فرض حالت نانوا و تعداد چهار نفر را نادرست تفسیر می‌کند؛ رسید Bread Builder با جرم هدف برابر نیست؛ و در ادیتور، پاک‌کردن dirty پس از پاسخ save می‌تواند تغییرات جدیدتر را بدون ذخیره و بدون هشدار خروج باقی بگذارد. دو بخش مستقل ادیتور نیز همان فیلدها را از snapshotهای جدا ذخیره می‌کنند و امکان بازنویسی تغییرات یکدیگر دارند. بنابراین افزایش تبلیغات یا آوردن کاربر واقعی، پیش از رفع این موارد، ریسک خرابی محتوا و از دست رفتن اعتماد دارد.

پایه‌های قابل استفاده وجود دارد: محاسبه مشترک تغذیه، گاردهای مبتنی بر نقش زنده، تراکنش ساخت ویزارد، escape مناسب JSON-LD و تفکیک پیش‌نمایش. **۲۱۹ تست منتخب در ۲۵ فایل، TypeScript و ESLint پاس شدند**، اما اتصال واقعی بین این بخش‌ها چندین نقص را از تست‌ها عبور داده است. DB از محیط این بررسی با `P1001` در دسترس نبود؛ پس وضعیت migration، شمارش واقعی SQL، آزمون زنده نقش‌ها و ظرفیت ترافیک تأیید نشده‌اند. وضعیت build در بخش اعتبارسنجی ثبت شده است.

## روش، شواهد و محدودیت‌ها

- کد برنامه، schema، مسیرهای API و صفحه، تست‌های مرتبط، اسکریپت‌های analytics/tier، تنظیمات استقرار و مستند بکاپ بررسی شدند. کد محصول، DB، migration و seed تغییر نکردند.
- [reproduce.cjs](<C:/Projects/byte/docs/launch-audit-2026-10-17/reproduce.cjs>) سورس TypeScript موجود را بارگذاری و اتصال DB را با stub جایگزین می‌کند. هر اتصال واقعی DB در این ابزار ممنوع است. اجرای آن: `node docs/launch-audit-2026-10-17/reproduce.cjs` از ریشه مخزن.
- [evidence.json](<C:/Projects/byte/docs/launch-audit-2026-10-17/evidence.json>) خروجی ۱۶ بازتولید است. شناسه‌های دارای پسوند `model` مدل ترتیب رخدادهای کد هستند؛ اجرای واقعی React/مرورگر محسوب نمی‌شوند. assertionهای ابزار، وجود نقص فعلی را نشان می‌دهند و تست پذیرش رفتار مطلوب نیستند.
- آزمایش مخرب روی حساب واقعی، brute force، تغییر محتوای DB یا اجرای cron انجام نشد. هیچ‌یک از تست‌های fixtureدار DB روی پایگاه فعلی اجرا نشدند.
- تصاویر موجود خانه موبایل و Cook Mode دسکتاپ بازبینی شدند. این تصاویر شواهد تاریخی‌اند؛ هدر تصویر Cook با کد جدید یکسان نیست. از آن‌ها برای اعلام صحت رابط HEAD یا ایراد قطعی layout استفاده نشده است. بازآزمایی تعاملی زنده و اندازه‌گیری bundle انجام نشد.
- 🔴 مانع لانچ؛ 🟡 ریسک مهم یا وابسته به فعال‌کردن قابلیت؛ 🟢 بهبود کم‌اولویت. «ایستا» یعنی مسیر شکست با خواندن کد روشن است؛ «اجرایی/stub» یعنی خود تابع یا handler با وابستگی ساختگی اجرا شده است.

## نقاط قوت مستند

| بخش | شاهد و ارزش عملی |
| --- | --- |
| محاسبه مشترک تغذیه | [recipe-nutrition.ts:148](<C:/Projects/byte/src/lib/recipe-nutrition.ts:148>): محاسبه عمومی و live kcal از یک accumulator استفاده می‌کنند؛ ریسک دو فرمول مستقل کاهش یافته است. پوشش مواد فاقد کالری نیز به‌صورت صریح برمی‌گردد. |
| گارد API | [admin-guard.ts:24](<C:/Projects/byte/src/lib/admin-guard.ts:24>): نقش و sessionVersion از DB خوانده می‌شود؛ نقش JWT به‌تنهایی مجوز mutation نیست. مالکیت در مسیرهای استفاده‌کننده از گارد بررسی می‌شود؛ استثناهای مهم پایین آمده‌اند. |
| پیش‌نمایش | [preview-guard.ts:24](<C:/Projects/byte/src/lib/preview-guard.ts:24>)، [proxy.ts:70](<C:/Projects/byte/src/proxy.ts:70>): session زنده، محدودیت staff و هدرهای no-store/noindex مستقل از UI پیاده شده‌اند. |
| ساخت ویزارد | [recipes.ts:704](<C:/Projects/byte/src/lib/repositories/recipes.ts:704>): recipe، variation و formula در یک transaction ساخته می‌شوند؛ رکورد نیمه‌ساخته حاصل شکست میانی باقی نمی‌ماند. |
| جلوگیری از تزریق در JSON-LD | [jsonld.ts:34](<C:/Projects/byte/src/lib/seo/jsonld.ts:34>): escape علامت‌های HTML، خروج زودهنگام از script با متن کنترل‌شده توسط نویسنده را مسدود می‌کند. |
| drill-down مواد | [taxonomy.ts:354](<C:/Projects/byte/src/lib/repositories/taxonomy.ts:354>): خواندن دسته‌ای کاربرد ماده و گروه‌بندی در حافظه؛ الگوی N+1 به‌ازای هر رسپی دیده نشد. تعداد فیزیکی SQL با joinهای Prisma اندازه‌گیری نشده است. |
| بکاپ و بازیابی | [BACKUP.md:23](<C:/Projects/byte/docs/BACKUP.md:23>): ابزار dump، بررسی آرشیو و drill روی DB موقت وجود دارد؛ نبود ابزار بکاپ را نباید به پروژه نسبت داد. اجرای زمان‌بندی‌شده و بازیابی اخیر هنوز نیاز به شاهد دارند. |

## یافته‌ها: امنیت و انتشار

### 🔴 F01 — IDOR نوشتن روی variation رسپی دیگر

**محل:** [recipes.ts:917](<C:/Projects/byte/src/lib/repositories/recipes.ts:917>)، [route.ts:136](<C:/Projects/byte/src/app/api/admin/recipes/[id]/route.ts:136>). **شاهد: اجرایی/stub.**

گارد، مالکیت رسپی داخل URL را بررسی می‌کند؛ سپس هر `variations[].id` ارسالی مستقیماً با `where: { id: vid }` به‌روزرسانی می‌شود. اینفلوئنسر مالک A می‌تواند شناسه variation رسپی B را در PATCH مربوط به A بفرستد و نام، مراحل یا وضعیت آن را تغییر دهد. مَپر عمومی نیز شناسه variation را منتشر می‌کند. ابزار بازتولید ثبت کرده که `foreign-variation` بدون قید `recipeId` نوشته شده است.

**اصلاح:** همه شناسه‌های فرزند را در همان transaction به رسپی مجاز محدود کنید؛ وجود حتی یک شناسه نامرتبط باید کل درخواست را رد کند. تست handler با مالک A و variation متعلق به B لازم است.

### 🔴 F02 — مسیر قدیمی، اختیار انتشار و تغییر مالک را به اینفلوئنسر می‌دهد

**محل:** [edit/route.ts:89](<C:/Projects/byte/src/app/api/admin/recipes/[id]/edit/route.ts:89>)، [edit/route.ts:224](<C:/Projects/byte/src/app/api/admin/recipes/[id]/edit/route.ts:224>). **شاهد: اجرای خود handler با stub.**

این مسیر اکنون `requireRecipeAuthor` دارد، اما همچنان `published` و `authorId` را می‌پذیرد. حذف authorId که در PATCH جدید انجام می‌شود، اینجا وجود ندارد. درخواست کامل با نقش influencer، `published:true` و `authorId:null` پاسخ ۲۰۰ گرفت و هر دو فیلد به repository رسیدند. برای رسپی قبلاً approved، انتشار دوباره بدون staff ممکن است؛ مسیر quick-create نیز `approvalStatus` را نمی‌نویسد و default دیتابیس approved است ([recipes.ts:645](<C:/Projects/byte/src/lib/repositories/recipes.ts:645>)).

**اصلاح:** whitelist فیلدها بر اساس نقش در تمام مسیرهای نوشتن، تثبیت مالک روی سرور و اختصاص انتشار/تأیید به مسیر مجاز staff. pending کردن ویرایش محتوای approved نیز باید سیاست صریح داشته باشد.

### 🔴 F03 — صفحه قدیمی variation، پیش‌نویس دیگران را افشا می‌کند

**محل:** [variation edit/page.tsx:27](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/[variation]/edit/page.tsx:27>)، [influencer-access.ts:40](<C:/Projects/byte/src/lib/influencer-access.ts:40>). **شاهد: ایستا.**

proxy این مسیر را برای اینفلوئنسر مجاز می‌داند و layout پنل نیز نقش influencer را می‌پذیرد. صفحه، بدون بررسی viewer/مالکیت، `getAdminVariationForEdit` را خوانده و variation کامل را به client می‌دهد. مراجعه مستقیم به آدرس variation شخص دیگر، متن draft و فرمول او را در دسترس قرار می‌دهد؛ ممنوعیت PUT این افشای GET/RSC را جبران نمی‌کند.

**اصلاح:** گارد مستقل صفحه، پیش از خواندن payload، با همان سیاست مالک یا staff؛ تست render/RSC برای اینفلوئنسر غیرمالک و مهمان.

### 🔴 F04 — session باطل‌شده با update دوباره معتبر می‌شود

**محل:** [auth.ts:78](<C:/Projects/byte/src/lib/auth.ts:78>). **شاهد: اجرایی/stub + بررسی پیاده‌سازی نصب‌شده next-auth.**

در `trigger:"update"`، نسخه JWT بدون مقایسه با نسخه قبلی، از DB تازه می‌شود. صاحب cookie قدیمی پس از تغییر رمز می‌تواند session update را درخواست کند و از کنترل sessionVersion عبور کند. بازتولید، نسخه قدیمی ۱ را با نسخه زنده ۹ به ۹ رساند. مسیر session در next-auth نصب‌شده، پس از callback توکن را دوباره امضا می‌کند؛ پس این صرفاً تغییر ظاهری client نیست.

**اصلاح:** session با نسخه نامعتبر را در update رد کنید. حفظ نشستِ تغییر‌دهنده رمز باید به احراز دوباره یا مکانیزمی متصل به همان عملیات موفق وابسته باشد، نه refresh عمومی نسخه. تست با دو نشست و تغییر/reset رمز ضروری است.

### 🔴 F05 — unpublish منطق معکوس دارد

**محل:** [recipes.ts:1267](<C:/Projects/byte/src/lib/repositories/recipes.ts:1267>). **شاهد: اجرایی/stub.**

عبارت `!(statusFa === "published" || statusEn === "published")` خلاف قرارداد کامنت است. unpublish هر دو زبان، وضعیت‌ها را draft و master را **true** می‌کند؛ unpublish یکی در حالی که دیگری منتشر است، master را **false** می‌کند. در نمونه اول رسپی approved از خروجی عمومی حذف نمی‌شود.

**اصلاح:** master از «حداقل یک locale منتشر است» مشتق شود؛ truth table تمام ترکیب‌های دو زبان و دو action آزموده شود. همین رفتار باید با مسیر content/publish سازگار شود.

### 🔴 F06 — variation منتشرنشده وارد خروجی عمومی و sitemap می‌شود

**محل:** [data/index.ts:573](<C:/Projects/byte/src/data/index.ts:573>)، [data/index.ts:439](<C:/Projects/byte/src/data/index.ts:439>)، [sitemap.ts:50](<C:/Projects/byte/src/app/sitemap.ts:50>). **شاهد: اجرایی/stub.**

`FULL_RECIPE_INCLUDE` تمام variationها را می‌خواند و mapper همه را عبور می‌دهد. recipe-level published/approved به فرزند اعمال نمی‌شود. بازتولید، variation با `published:false` و متن منتشرنشده را از getter عمومی دریافت کرد. مسیر جزئیات variation و پارامتر انتخاب Cook نیز همین مجموعه را مصرف می‌کنند؛ sitemap همه را فهرست می‌کند.

**اصلاح:** projection عمومیِ published-only را از projection پیش‌نمایش و ادمین جدا کنید. انتخاب default variation، تغذیه، SEO و sitemap باید همان مجموعه عمومی را مصرف کنند؛ رسپی بدون variation عمومی نباید draft را fallback کند.

### 🟡 F07 — gate انتشار، هم نان‌محور است و هم سمت سرور الزام نمی‌شود

**محل:** [publish-blockers.ts:45](<C:/Projects/byte/src/lib/editor/publish-blockers.ts:45>)، [recipes.ts:1247](<C:/Projects/byte/src/lib/repositories/recipes.ts:1247>)، [partners.ts:438](<C:/Projects/byte/src/lib/repositories/partners.ts:438>). **شاهد: تابع اجرایی + ایستا برای مسیرهای انتشار.**

رسپی سالم سوپ/قهوه بدون آرد، همیشه blocker آرد دارد؛ نوع ورودی حتی measureMode ندارد. از سوی دیگر setRecipePublish، content/publish و approval API، این oracle را اجرا نمی‌کنند. در نتیجه UI می‌تواند غذای سالم را مسدود کند و فراخوانی مستقیم staff محتوای ناقص را منتشر کند. تأیید ویزارد هم مستقیماً published را true می‌کند.

**اصلاح:** gate متناسب با mode، روی داده ذخیره‌شده و در مرز تمام عملیات انتشار/approval اجرا شود. UI همان نتیجه را نمایش دهد. حداقل سناریوها: نان، سوپ، نوشیدنی نسبتی، داده ناقص و unpublish آزاد.

### 🟡 F14 — ورود رمزعبوری rate limit ندارد

**محل:** [auth.ts:44](<C:/Projects/byte/src/lib/auth.ts:44>)، [nextauth/route.ts:8](<C:/Projects/byte/src/app/api/auth/[...nextauth]/route.ts:8>). **شاهد: ایستا.**

محدودکننده روی register/change/reset وجود دارد، اما مسیر Credentials authorize مستقیماً query و bcrypt انجام می‌دهد. در تنظیمات Caddy ارائه‌شده هم محدودکننده ورود دیده نشد. بنابراین ادعای «auth rate limit موجود» برای sign-in صدق نمی‌کند؛ امکان سیاست حفاظتی خارج مخزن تأیید نشده است.

**اصلاح:** محدودکننده برای ترکیب حساب و IP پیش از هزینه bcrypt، خطای عمومی و ثبت شمارش شکست بدون رمز. برای چند process، storage مشترک لازم می‌شود.

### 🟡 F15 — اعطای staff بر اساس ایمیلِ اثبات‌نشده

**محل:** [register/route.ts:71](<C:/Projects/byte/src/app/api/auth/register/route.ts:71>). **شاهد: ایستا؛ مشروط به ADMIN_EMAILS غیرخالی و آدرس ثبت‌نشده.**

ثبت‌نام عمومی، تطبیق رشته ایمیل با allow-list را برای staff شدن کافی می‌داند؛ کنترل مالکیت آن صندوق ایمیل وجود ندارد. کسی که پیش از صاحب اصلی آدرس مجاز را ثبت کند، staff می‌شود. این یافته درباره مقدار محرمانه فعلی env ادعایی ندارد.

**اصلاح:** ثبت‌نام عمومی همیشه user بسازد؛ ارتقا با ادمین، دعوت‌نامه معتبر یا پس از اثبات مالکیت ایمیل انجام شود. اگر این allow-list در production فعال است، رفع آن مانع لانچ است.

### 🟡 F23 — Cook Mode در صورت فعال‌بودن Club، محتوای قفل‌شده را دور می‌زند

**محل:** [cook/page.tsx:42](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/page.tsx:42>)، [cook-screen.tsx:315](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:315>)، [data/index.ts:1044](<C:/Projects/byte/src/data/index.ts:1044>). **شاهد: ایستا؛ مشروط به gating روشن.**

layout عمومی snapshot را sanitize می‌کند، اما صفحه Cook رسپی خام را مستقل از snapshot می‌گیرد و مستقیم به component می‌دهد. متن `is_pro_tip` از همین prop خام نمایش داده می‌شود. اعمال قفل در provider، prop فرزند را تغییر نمی‌دهد.

**اصلاح:** تصمیم دسترسی را در getter/projection مصرفی Cook اعمال کنید؛ payload/RSC مهمان نباید متن واقعی قفل‌شده را داشته باشد. تا آن زمان Club دارای محتوای پولی فعال نشود.

## یافته‌ها: صحت محاسبات و state

### 🔴 F08 — موفقیت save، تغییرات حین درخواست را از autosave و هشدار خروج حذف می‌کند

**محل:** [recipe-editor.tsx:434](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:434>)، [recipe-editor.tsx:465](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:465>)، [recipe-editor.tsx:513](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:513>). **شاهد: ایستا + مدل ترتیب رخداد.**

save با snapshot A شروع می‌شود؛ کاربر B را می‌نویسد؛ effect، dirtyDuringSave را true می‌کند؛ پاسخ A، `setAutosaveDirty(false)` می‌زند. reducer درست به dirty برمی‌گردد، اما ticker و beforeunload از boolean دیگری استفاده می‌کنند. چون snapshot B دوباره تغییر نکرده، effectِ diff مجدداً اجرا نمی‌شود. B تا ویرایش بعدی autosave نمی‌شود و اگر formula dirty نباشد هشدار خروج هم خاموش است.

**اصلاح:** snapshot ارسالی را baseline ذخیره‌شده قرار دهید و dirty را در برابر snapshot فعلی محاسبه کنید؛ یک منبع وضعیت برای ticker، shell و خروج. تست با پاسخ شبکه معوق و ویرایش قبل از resolve لازم است.

### 🟡 F09 — redo چندمرحله‌ای در bridge قطع می‌شود

**محل:** [recipe-editor.tsx:298](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:298>)، [recipe-editor.tsx:303](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:303>). **شاهد: مدل مستقیم فراخوانی‌های stack/bridge.**

پس از checkpointهای A و B و وضعیت C، دو undo کاربر را به A می‌رساند. هر undo همان `redoCacheRef` تک‌خانه‌ای را بازنویسی می‌کند. یک redo به B می‌رود و cache را null می‌کند؛ دیگر بازگشت به C ممکن نیست، با اینکه future خود stack هنوز خالی نشده است. پاک‌شدن redo پس از ویرایش جدید نیز تا push هنگام save عقب می‌افتد.

**اصلاح:** مدل واحد past/present/future که وضعیت ترک‌شده را در هر undo ثبت کند؛ حذف cache موازی. تست C→B→A→B→C و branch جدید پیش از save.

### 🔴 F10 — Cook Mode نان، درصد را مقدار استاندارد می‌خواند

**محل:** [data/index.ts:253](<C:/Projects/byte/src/data/index.ts:253>)، [cook-screen.tsx:80](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:80>). **شاهد: اجرای mapper عمومی + scaler.**

mapper برای mode=bakers هیچ `measure_mode` نمی‌فرستد، ولی Cook نبودن آن را standard فرض می‌کند. نمونه آرد ۱۰۰٪ و آب ۶۰٪ با هدف ۴×۲۵۰ گرم، به‌جای مجموع ۱۰۰۰ گرم، مجموع **۱۶۰** تولید کرد؛ واحد g هم ممکن است از mapper حذف شده باشد. کنترل تعداد/وزن مخصوص نان نیز با mode اشتباه انتخاب می‌شود.

**اصلاح:** mode در قرارداد عمومی صریح باشد یا default سازگار bakers در تمام مصرف‌کنندگان تعریف شود. تست باید از رکورد DB/mَپر شروع شود؛ پاس‌شدن scaler با ورودی دست‌ساز کافی نیست.

### 🔴 F11 — رسپی چهار‌نفره در Cook یک‌نفره فرض می‌شود

**محل:** [data/index.ts:419](<C:/Projects/byte/src/data/index.ts:419>)، [cook-screen.tsx:97](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:97>)، [scaler.ts:49](<C:/Projects/byte/src/lib/cook/scaler.ts:49>). **شاهد: اجرای mapper + scaler.**

mapper عدد default یعنی ۴ را حذف می‌کند؛ Cook و scaler مقدار مفقود را ۱ می‌گیرند. برای ۱۰۰ گرم ماده در رسپی چهار نفره و انتخاب دو نفر، خروجی **۲۰۰ گرم** است، در حالی که باید **۵۰ گرم** باشد. تغذیه server از ستون DB مقدار ۴ را می‌خواند و با این نمایش ناسازگار می‌شود.

**اصلاح:** servings صریح و مشترک بین UI، اسکیلر، تغذیه و SEO؛ default تاریخی ۴ در صورت پشتیبانی از داده قدیمی در یک adapter اعمال شود.

### 🔴 F12 — جرم رسید Bread Builder از جرم هدف کمتر است

**محل:** [bread-math.ts:149](<C:/Projects/byte/src/lib/bread-math.ts:149>)، [bread-math.ts:168](<C:/Projects/byte/src/lib/bread-math.ts:168>). **شاهد: اجرای pure function.**

`totalDoughPct` خودِ آرد را هم شامل می‌شود؛ تقسیم هدف بر `1 + totalDoughPct/100`، سهم آرد را دوباره در مخرج اضافه می‌کند. برای آرد۱۰۰/آب۶۰/نمک۲ و هدف۱۰۰۰، مجموع رسید **۶۱۸٫۳۲ گرم** است، ولی `totalDoughG` همان۱۰۰۰ اعلام می‌شود. بنابراین «جمع کل درست» به‌تنهایی تست مناسبی نیست.

**اصلاح:** قرارداد پایه درصد و preferment یکدست شود و invariant مجموع رسید اصلی+preferment برابر جرم هدف آزموده شود. اثر آن روی preview، tag هیدراتاسیون و مقایسه با rowGrams نیز بررسی شود.

### 🔴 F13 — دو جزیره ادیتور تغییرات هم را بازنویسی می‌کنند

**محل:** [recipe-edit-shell.tsx:134](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/edit/recipe-edit-shell.tsx:134>)، [edit-client.tsx:403](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/edit/edit-client.tsx:403>)، [recipe-editor.tsx:336](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/editor/recipe-editor.tsx:336>). **شاهد: ایستا؛ بازتولید مرورگری انجام نشده است.**

Family و Builder هم‌زمان mounted می‌مانند؛ هرکدام عنوان، توضیح، تصویر و SEO را از initial props در state مستقل نگه می‌دارند. عنوان را در Family ذخیره کنید، سپس در بخش Steps تغییری بدهید: autosave جزیره Builder، عنوان قدیمی خود را هم PATCH می‌کند. Family save نیز تغییرات base در Builder را می‌تواند برگرداند. پاسخ موفق save، state جزیره دیگر را sync نمی‌کند و refresh هم برای state مقداردهی‌شده از props تضمین sync نیست.

**اصلاح:** مالک state و ذخیره فیلدهای مشترک یکی شود؛ یا هر جزیره فقط فیلدهای تحت مالکیتش را بنویسد و نسخه سرور را کنترل کند. مسیر Family هشدار beforeunload مستقل هم ندارد؛ dirty آن باید در هشدار خروج واحد لحاظ شود.

### 🟡 F24 — جریان ویرایش اینفلوئنسر در چند نقطه با گاردها سازگار نیست

**محل:** [formula/route.ts:35](<C:/Projects/byte/src/app/api/admin/variations/[vid]/formula/route.ts:35>)، [edit/route.ts:205](<C:/Projects/byte/src/app/api/admin/recipes/[id]/edit/route.ts:205>)، [users.ts:505](<C:/Projects/byte/src/lib/repositories/users.ts:505>). **شاهد: ایستا.**

ادیتور مشترک به اینفلوئنسر داده می‌شود، اما SAVE FORMULA از API با requirePanel استفاده می‌کند و برای او ۴۰۳ می‌شود. در Family هم authorId فعلیِ اینفلوئنسر ارسال می‌شود، ولی listAuthors فقط نقش‌های پنل را برمی‌گرداند؛ اعتبارسنجی authorId او ۴۰۰ می‌دهد. null کردن authorId برای ردشدن از این مشکل، مالکیت را از بین می‌برد و راه‌حل محسوب نمی‌شود.

**اصلاح:** ذخیره فرمول با گارد مالکیت variation→recipe، مالک ثابت سمت سرور، و کنترل‌های UI متناسب با مجوز. سناریوی کامل create→edit→save→submit با influencer پیش از onboarding اجرا شود.

### 🟡 F25 — پوشش کامل کالری، ماکروی نامعلوم را صفر واقعی نشان می‌دهد

**محل:** [recipe-nutrition.ts:181](<C:/Projects/byte/src/lib/recipe-nutrition.ts:181>)، [recipe-nutrition.tsx:45](<C:/Projects/byte/src/components/recipe/recipe-nutrition.tsx:45>). **شاهد: اجرایی pure function + بررسی نمایش.**

پوشش فقط بر وجود calories تکیه دارد؛ protein/carbs/fat/fiber با `??0` جمع می‌شوند. ماده با calories=200 و protein=null نتیجه protein=0 و coverage=1/1 می‌دهد، و کارت بدون هشدار partial آن را نمایش می‌دهد. این مورد با قاعده «نامعلوم مساوی صفر نیست» تعارض دارد.

**اصلاح:** پوشش به‌ازای هر ماکرو یا وضعیت unknown/partial مستقل، با نمایش «—»/توضیح مناسب؛ کالری معلوم نباید دانستن پروتئین را القا کند.

### 🟡 F26 — تایمر بر تعداد callback تکیه دارد، نه زمان سپری‌شده

**محل:** [cook-screen.tsx:114](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:114>). **شاهد: ایستا.**

هر callback فقط یک ثانیه کم می‌کند؛ اگر tab معلق، مرورگر کند یا صفحه موبایل قفل شود، زمان ازدست‌رفته جبران نمی‌شود. wake lock تضمین اجرای پیوسته callback نیست و همه دستگاه‌ها آن را نمی‌پذیرند.

**اصلاح:** deadline/elapsed time با clock و محاسبه مجدد هنگام visibilitychange؛ تست fake clock برای جهش زمانی و smoke test پس‌زمینه در مرورگر واقعی.

## یافته‌ها: داده، analytics، SEO و عملیات

### 🟡 F16 — rollup و حذف raw اتمیک نیستند و همه داده را در حافظه می‌خوانند

**محل:** [aggregate-analytics.mjs:29](<C:/Projects/byte/scripts/aggregate-analytics.mjs:29>)، [aggregate-analytics.mjs:57](<C:/Projects/byte/scripts/aggregate-analytics.mjs:57>). **شاهد: ایستا.**

ابتدا تمام PageViewها، حتی امروز، خوانده می‌شوند؛ هر گروه upsert و سپس با عملیات جدا حذف می‌شود. بین این دو، خواننده raw+daily را دوبار می‌شمارد؛ crash این وضع را تا اجرای مجدد نگه می‌دارد. ردیف دیررس برای روز قبلاً rollupشده نیز در اجرای بعدی، totals همان روز را با تعداد ردیف‌های تازه **جایگزین** می‌کند و تاریخچه قبلی را از دست می‌دهد.

**اصلاح:** انتخاب روزهای بسته روی DB، پردازش دسته‌ای، مالکیت یگانه job و transaction برای جابه‌جایی گروه؛ سیاست صریح برای دیررس‌ها و rerun. تست تزریق شکست، اجرای هم‌زمان و درج دیررس لازم است.

### 🟡 F17 — uniqueVisitors پس از rollup معنایش عوض می‌شود

**محل:** [aggregate.ts:80](<C:/Projects/byte/src/lib/analytics/aggregate.ts:80>)، [aggregate.ts:155](<C:/Projects/byte/src/lib/analytics/aggregate.ts:155>). **شاهد: اجرایی pure function.**

raw، hash یک نفر را میان پروفایل و رسپی dedupe می‌کند؛ daily، unique هر entity را جمع می‌کند. یک نفر که در یک روز پروفایل و یک رسپی ببیند، پیش از rollup یک نفر و پس از آن دو نفر است. چرخش روزانه hash، دو entity در همان روز را مستقل نمی‌کند. همچنین top-N هر منبع قبل از merge بریده می‌شود؛ کاندیدایی که در هر منبع ششم است، ممکن است در مجموع جزو پنج اول باشد و حذف شود.

**اصلاح:** معنای سنجه را تثبیت کنید: entity-visitors را با همین نام نمایش دهید، یا rollup در سطح creator/day قابل dedupe داشته باشید. ranking پس از merge مجموعه کامل انجام شود. تعداد افراد یکتای چندروزه با hash روزانه قابل ادعای دقیق نیست.

### 🟡 F18 — grace پس از بازیابی tier پاک نمی‌شود

**محل:** [calculate-tiers.ts:75](<C:/Projects/byte/src/lib/tiers/calculate-tiers.ts:75>)، [calculate-tiers.ts:112](<C:/Projects/byte/src/lib/tiers/calculate-tiers.ts:112>)، [calculate-tiers.mjs:74](<C:/Projects/byte/scripts/calculate-tiers.mjs:74>). **شاهد: اجرای batch با stub.**

planner وقتی computed=current شود، action=none و graceUntil=null می‌دهد؛ batch برای none بدون نوشتن continue می‌کند. deadline قبلی باقی می‌ماند. در بازتولید، کاربر پس از بازیابی gold، روز بعد با افت مجدد فوراً silver شد، چون grace منقضی‌شده قبلی هنوز در DB بود. cron مستقل همین الگو را تکرار کرده است.

**اصلاح:** تغییر deadline را حتی بدون تغییر tier ذخیره کنید؛ از کپی مستقل منطق در cron پرهیز یا اجرای خود cron را با همان سناریوها تست کنید.

### 🟡 F19 — JSON-LD واحدها و mode را از دست می‌دهد؛ کلید کالری نادرست است

**محل:** [data/index.ts:1294](<C:/Projects/byte/src/data/index.ts:1294>)، [jsonld.ts:230](<C:/Projects/byte/src/lib/seo/jsonld.ts:230>)، [jsonld.ts:257](<C:/Projects/byte/src/lib/seo/jsonld.ts:257>). **شاهد: اجرای builder + بررسی adapter.**

SEO adapter فقط bakers_pct را عبور می‌دهد و builder همه مقدارها را با فرمول نان به گرم تبدیل می‌کند. نمونه standard با «۵۰۰ml آب و ۲tbsp روغن»، «۱۰۰g آب و ۰g روغن» منتشر کرد. تغذیه JSON-LD هم از nutritionJson دستی می‌آید، نه محاسبه مشترک عمومی؛ و کلید `calorie` به‌جای `calories` صادر می‌شود. حذف servings=4 از mapper نیز recipeYield را از این حالت حذف می‌کند.

**اصلاح:** ورودی SEO شامل mode و unit واقعی باشد؛ مقدار اعلام‌شده با رابط عمومی تطبیق داشته باشد. تغذیه معلوم و قابل‌دفاع از منبع مشترک و در مبنای هر وعده تولید شود، یا حذف شود. مرجع رسمی [Google Recipe structured data](https://developers.google.com/search/docs/appearance/structured-data/recipe) کلید `nutrition.calories` و تعداد وعده هنگام ارائه کالری را مشخص کرده است.

### 🟡 F20 — snapshot عمومی و خواندن تکراری، هزینه رشد کاتالوگ را بالا می‌برند

**محل:** [site/layout.tsx:31](<C:/Projects/byte/src/app/(site)/layout.tsx:31>)، [data/index.ts:1088](<C:/Projects/byte/src/data/index.ts:1088>)، [creator/page.tsx:48](<C:/Projects/byte/src/app/(site)/creators/[handle]/page.tsx:48>). **شاهد: تحلیل ایستا؛ اندازه‌گیری ترافیک انجام نشده است.**

هر snapshot همه مواد، رسپی‌ها با تمام فرمول و مراحل، مقالات و محصولات را به ContentProvider کلاینت می‌دهد. پروفایل یک creator هم کل recipes و nutrition index کل کاتالوگ را می‌خواند و بعد فیلتر می‌کند. صفحه رسپی برای metadata، body و SEO، getter کامل یکسان را چندبار صدا می‌زند؛ memoization صریح برای queryهای Prisma دیده نشد. explore نیز همه رسپی‌های سه vertical را می‌خواند و سپس در حافظه cap می‌کند.

**اصلاح:** snapshot سبک برای chrome/کارت‌ها، payload جزئیات فقط در صفحه لازم، queryهای author-scoped و default variation عمومی؛ dedupe در scope درخواست و caching مشترکِ عمومی با invalidation مشخص. حفاظت از payload شخصی هنگام روشن‌بودن gating حفظ شود.

### 🟡 F21 — ویرایش جزئی پروفایل، handle را پاک می‌کند

**محل:** [creator/profile/route.ts:57](<C:/Projects/byte/src/app/api/admin/creator/profile/route.ts:57>). **شاهد: اجرای handler با stub.**

schema، instagramHandle را optional معرفی کرده، اما handler نبودن آن را null می‌کند و می‌نویسد. ارسال فقط bioFa با پاسخ۲۰۰، handle موجود را پاک کرد؛ سپس verification هم reset می‌شود. ممکن است فرم فعلی همیشه handle بفرستد، ولی قرارداد API و مصرف‌کننده جزئی آن شکسته است.

**اصلاح:** omitted یعنی بدون تغییر؛ null صریح یعنی پاک‌کردن. تغییر handle و invalidate تأیید در یک عملیات قابل اتکا انجام شود و پاسخ، وضعیت تأیید نهایی را برگرداند.

### 🟡 F22 — شواهد آمادگی عملیاتی برای production کامل نیست

**محل:** [next.config.ts:3](<C:/Projects/byte/next.config.ts:3>)، [proxy.ts:70](<C:/Projects/byte/src/proxy.ts:70>)، [Caddyfile:1](<C:/Projects/byte/Caddyfile:1>)، [env.ts:8](<C:/Projects/byte/src/lib/env.ts:8>)، [track/route.ts:59](<C:/Projects/byte/src/app/api/analytics/track/route.ts:59>).

proxy هدر request-id و preview می‌گذارد؛ هدرهای امنیتی عمومی ادعاشده در سند در این فایل‌ها دیده نشد. فایل Caddy موجود تنها listener پورت۸۱ دارد؛ TLS/هدرهای upstream production را نمی‌توان از آن نتیجه گرفت. health route، نمونه env قابل نسخه‌بندی و runbook لانچ وجود ندارد. `ANALYTICS_SALT` هم در env validator الزام نشده و fallback عمومی دارد؛ اگر تنظیم نشود، hash با ورودی کم‌دامنه IP و salt معلوم، حریم خصوصی مورد ادعا را فراهم نمی‌کند. ابزار بکاپ موجود است، ولی scheduler/offsite/alert از کد ثابت نشد.

**اصلاح:** health زنده و readiness با پاسخ غیرمحرمانه، env نمونه و validation production شامل salt محرمانه، هدرهای متناسب با منابع واقعی، بستن دسترسی مستقیم به app پشت proxy، اثبات HTTPS، زمان‌بندی job و بکاپ offsite با alert و drill بازیابی. وجود سیاست بیرون مخزن باید مستند و آزمایش شود، نه از نبود فایل نفی شود.

### 🟢 F27 — جهت رابط انگلیسی Cook همچنان RTL است

**محل:** [cook-screen.tsx:239](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:239>)، [cook-screen.tsx:357](<C:/Projects/byte/src/app/(site)/recipes/[slug]/cook/cook-screen.tsx:357>)، [tap-zone.ts:18](<C:/Projects/byte/src/lib/cook/tap-zone.ts:18>). **شاهد: ایستا.**

با عوض‌شدن متن به انگلیسی، root و عنوان پایان همچنان dir=rtl می‌مانند و چپ همیشه next است. متن مراحل dir=auto و اعداد مهم dir=ltr دارند که درست است، اما زبان و جهت تعامل یکپارچه نیستند.

**اصلاح:** direction و intent جهت‌دار از زبان مشترک مشتق شوند؛ تست FA/EN با متن ترکیبی، نام لاتین، واحد و صفحه موبایل. برای labelهای ثابت انگلیسی در FeaturedCreators نیز [featured-creators.tsx:21](<C:/Projects/byte/src/components/creator/featured-creators.tsx:21>) جهت و ترجمه بررسی شود.

## ماتریس دسترسی مشاهده‌شده

این جدول ترکیب کنترل‌های موجود در کد است؛ به‌جز موارد مشخص‌شده در evidence، تست شبکه با حساب زنده نیست.

| سطح | مهمان | influencer مالک | influencer غیرمالک | staff |
| --- | --- | --- | --- | --- |
| GET/PATCH رسپی جدید | رد توسط API guard | مجاز | رد | مجاز |
| فرزند ارسالی در PATCH رسپی خود | رد | **می‌تواند فرزند دیگری را هدف بگیرد؛ F01** | با استفاده از رسپی خودش همین رخنه را دارد | مجاز؛ همچنان scope نادرست است |
| PUT قدیمی Family | رد | **فیلدهای privileged پذیرفته می‌شود؛ F02** | رد توسط مالکیت URL | مجاز |
| صفحه قدیمی variation | layout اجازه نمی‌دهد محتوا تحویل شود | مجاز | **کنترل مالکیت ندارد؛ F03** | مجاز |
| SAVE FORMULA جدید | رد | **۴۰۳؛ F24** | رد | مجاز |
| publish/approval API رسمی | رد | رد | رد | مجاز؛ gate محتوایی سرور ناقص است |
| preview | login | forbidden | forbidden | مجاز با session معتبر |
| variation draft زیر خانواده عمومی | **در payload عمومی هست؛ F06** | همان داده عمومی | همان داده عمومی | همان داده عمومی |

Route client-side یا دست‌کاری query، به‌خودی‌خود bypass اثبات‌شده تازه‌ای نیست؛ اشکال اصلی در کنترل سمت سرور صفحه/فرزند و whitelist فیلدهاست. برای مهاجم غیرمالک، صرف فراخوانی GET رسپی جدید با شناسه قربانی از گارد عبور نمی‌کند.

## عملکرد، ایندکس‌ها و ظرفیت ۵۰ اینفلوئنسر

**پیش‌بینی اولین گلوگاه:** هنگام ورود هم‌زمان مخاطبان اینستاگرام، cold render و بازسازی cache همراه snapshot کامل کاتالوگ محتمل‌ترین فشار روی DB، CPU serialization و شبکه است؛ نه خود ضرب‌وجمع تغذیه. با ISR گرم و کاتالوگ کوچک، این هزینه کمتر می‌شود. روشن‌شدن gating مسیر را viewer-dependent می‌کند و این فرض باید جدا اندازه‌گیری شود. این پیش‌بینی از ساختار کد است، نه نتیجه load test.

| مسیر/عملیات | شاهد ایستا | نتیجه و محدودیت |
| --- | --- | --- |
| `/` | settings + شش findMany snapshot؛ چهار خواندن صفحه؛ یک خواندن featured creators | در مسیر معمول gating خاموش، ۱۲ فراخوانی منطقی Prisma از این اجزا؛ تعداد فیزیکی SQL با includeها می‌تواند بیشتر باشد. این عدد از log اندازه‌گیری نشده است. |
| `/recipes/[slug]` | getter کامل در metadata، page و SEO؛ snapshot؛ تغذیه؛ context analytics؛ چهار خواندن تکمیلی SEO | خواندن تکراری مشخص است. تعداد SQL و latency قطعی بدون DB و log اعلام نمی‌شود؛ influencer علاوه بر آن count raw و aggregate daily دارد. |
| پروفایل creator | کل کاتالوگ + nutrition index سراسری، سپس انتخاب رسپی نویسنده | با رشد تعداد رسپی‌ها، هزینه یک پروفایل مستقل از تعداد رسپی‌های خودش بالا می‌رود. |
| ۵۰ ادیتور با autosave فعال | cadence پانزده‌ثانیه‌ای و یک update جدا برای هر variation در transaction | میانگین نظری حدود۳٫۳ درخواست autosave در ثانیه، با burst و تعداد variation وابسته به الگوی کار؛ این ظرفیت اثبات‌شده سرور نیست. دو جزیره و invalidationهای گسترده ابتدا اصلاح شوند. |
| cron tier | خواندن batch کاربران، پردازش ترتیبی و چند count برای هر کاربر | برای۵۰ نفر فوراً نیاز به صف پیچیده ثابت نمی‌شود؛ زمان job، شکست و هم‌پوشانی اجرا باید مانیتور شود. |
| analytics | گزارش raw در حافظه، rollup بدون فیلتر اولیه روز | با افزایش بازدید و توقف cron، read volume و حافظه بیشتر می‌شود. هر beacon نیز query وجود entity و insert دارد. |

ایندکس‌های پایه مناسب وجود دارند: Recipe روی authorId، approvalStatus و published/featured؛ FormulaItem روی ingredientId و variationId؛ PageView روی entityType/entityId/date و date؛ PageViewDaily کلید یکتای entity/day؛ User روی role و referredBy ([schema.prisma:345](<C:/Projects/byte/prisma/schema.prisma:345>)، [schema.prisma:778](<C:/Projects/byte/prisma/schema.prisma:778>)). افزودن ایندکس بدون EXPLAIN توصیه نمی‌شود. کاندیداهای بررسی با داده واقعی: Recipe(authorId,published,approvalStatus,updatedAt) برای countهای tier، و User(referredBy,referredAt) برای cap روزانه دعوت. role از نوع String تصمیم ثبت‌شده است و defect تلقی نشده است.

`canReferToday` و ایجاد user دو عملیات جدا هستند ([register/route.ts:80](<C:/Projects/byte/src/app/api/auth/register/route.ts:80>))؛ cap۲۰ در ثبت‌نام‌های هم‌زمان تضمین سخت ندارد. برای پایلوت کم‌حجم قابل‌مدیریت است؛ پیش از اتکا به پاداش مالی باید با قفل/تراکنش یا سهمیه اتمیک محکم شود. این مورد حمله عملی در این بررسی نشده است.

Cook و Wizard به client component متکی‌اند؛ در importهای بررسی‌شده کتابخانه سنگین نمودار یا speech اضافه نشده است. با این حال layout، providerها و chrome نیز در payload مؤثرند. وزن gzip، JavaScript انتقالی و LCP/INP روی موبایل اندازه‌گیری نشد؛ حجم فایل سورس یا تصویر screenshot جایگزین این اندازه‌گیری نیست.

## SEO، هویت بصری و بدهی قابل‌تعویق

- canonical خانواده و Cook به مسیر خانواده اشاره می‌کنند؛ Cook noindex دارد و preview در sitemap وارد نشده است. مشکل واقعی sitemap فعلی، variation پیش‌نویس F06 است. پروفایل‌های creator در sitemap اضافه نشده‌اند و lastModified برای همه اقلام `new Date()` است ([sitemap.ts:44](<C:/Projects/byte/src/app/sitemap.ts:44>))؛ پس از رفع موارد اصلی، تاریخ واقعی محتوا و پروفایل‌های عمومی واجد شرایط اضافه شوند.
- زبان عمومی در client تغییر می‌کند و metadata رسپی فارسی است. این رفتار تجربه دوزبانه می‌دهد، اما اثبات index مستقل انگلیسی نیست؛ اگر SEO انگلیسی هدف لانچ است، URL و metadata زبان‌دار نیاز به تصمیم محصول دارد.
- جست‌وجوی سورس JSX، نقض روشن `backdrop-blur` یا `rounded-2xl/3xl` در صفحات محصول نشان نداد. `rounded-full` آواتار خارج از خط قرمز بیان‌شده است و bug گزارش نمی‌شود. hexهای یافت‌شده عمدتاً در sprite، OG، چاپ و preview نتایج جست‌وجو هستند؛ هر hex خام لزوماً drift نیست. نبود نقض در grep، تأیید بصری تمام themeها نیست.
- تصاویر تاریخی خانه، مرز سخت و سایه و تایپوگرافی برند را نشان می‌دهند؛ فضای خالی Cook به‌تنهایی defect نیست. بررسی تاریخی GSAP را نمی‌توان با یک capture خام نقض کرد. تست contrast توکن‌ها پاس شد، ولی اندازه فونت و همه ترکیب‌های واقعی UI به‌صورت زنده تأیید نشده‌اند.
- checkout برای لانچ محتوایی می‌تواند عقب بماند، مشروط به اینکه مسیر خرید، پرداخت و وعده تحویل به کاربر القا نکند. CM2، آفلاین، voice و کارت استوری مانع فنی ضروری پایلوت نیستند. اصلاح String role به enum، نصب Redis صرفاً به‌خاطر عدد۵۰، یا بازطراحی هویت بصری اولویت بالاتر از امنیت و صحت داده ندارند.

## کیفیت تست‌ها و پذیرش اصلاحات

تست‌های pure، قرارداد محلی خود را بررسی می‌کنند؛ مشکل، نسبت‌دادن تضمین end-to-end به آن‌هاست. نمونه مشخص: [step-image.test.ts:40](<C:/Projects/byte/src/lib/editor/step-image.test.ts:40>) با اجرای reducer درباره جلوگیری از save هم‌زمان نتیجه می‌گیرد، اما ترتیب await slug-check، dispatch React و تغییر snapshot را اجرا نمی‌کند. [recipe-edit-page.test.ts:32](<C:/Projects/byte/src/app/admin/(panel)/recipes/[id]/edit/recipe-edit-page.test.ts:32>) وجود رشته Promise.all را pin می‌کند؛ تست آخر هم همان Promise.all را در خود تست می‌سازد و صفحه را اجرا نمی‌کند. این pinها برای معماری کمکی‌اند، ولی اثبات scope، latency یا رفتار واقعی UI نیستند.

تست‌های scaler ورودی دارای mode/servings صریح می‌سازند و قرارداد mapper را نمی‌گیرند؛ در نتیجه F10/F11 با تست سبز ممکن است. تست‌های UndoStack قرارداد کلاس را می‌گیرند، اما bridge دو undo و دو redo را پوشش نمی‌دهند. تست planner tier هم کافی نیست؛ batch و cron باید پاک‌شدن deadline را در ذخیره واقعی بررسی کنند.

پذیرش اصلاحات پیش از لانچ، بدون نیاز به jsdom:

1. **API/مجوز:** اجرای خود handler با mock وابستگی برای مهمان، مالک، غیرمالک و staff؛ foreign child در PATCH، فیلدهای انتشار/مالک و token نسخه قدیمی. سپس smoke روی DB آزمایشی جدا با دو اینفلوئنسر.
2. **انتشار عمومی:** truth table unpublish؛ انتشار ناقص از هر سه ورودی publish/content/approval؛ draft variation در getter، RSC، Cook و sitemap غایب باشد؛ Club روشن نباید متن pro در پاسخ مهمان بفرستد.
3. **قرارداد دامنه:** رکورد→mapper→Cook→SEO برای bakers/standard/ratio؛ servings=4، واحد ml/tbsp/piece، پوشش صفر و ماکروی ناقص؛ مجموع رسید برابر جرم هدف با و بدون preferment.
4. **state واقعی:** با مرورگر و شبکه تأخیردار، ویرایش حین save، failure→retry، رفت‌وبرگشت Family/Steps، تغییر پیش از autosave، دو undo/دو redo و خروج با dirty Family. pure oracleها حفظ شوند، اما کافی تلقی نشوند.
5. **jobها:** rollup همراه failpoint، دیررس و rerun؛ tier با افت→بازیابی→افت تازه؛ این‌ها روی DB آزمایشی و transaction واقعی هم اجرا شوند.
6. **عملیات/کارایی:** build کامل در محیط production، log شمارش SQL روی cold/warm cache، تست بار محدودِ خواندن و ادیت هم‌زمان، cron heartbeat، سلامت DB و drill بازگردانی. معیار ظرفیت پس از معلوم‌شدن ماشین و بودجه latency تعیین شود.

## اعتبارسنجی انجام‌شده

| بررسی | نتیجه |
| --- | --- |
| `npx tsc --noEmit --incremental false` | موفق، exit۰ |
| `npm run lint` | موفق، exit۰ |
| گروه۱ تست بدون mutation DB | ۹۸ تست در۱۱ فایل، موفق |
| گروه۲ تست بدون mutation DB | ۱۲۱ تست در۱۴ فایل، موفق |
| مجموع تست منتخب | **۲۱۹ تست در۲۵ فایل**؛ کل مجموعه۱۰۶۶تایی مجدداً تأیید نشده است |
| ابزار بازتولید این بررسی | ۱۶ سناریو، موفق در بازتولید وضع فعلی؛ بدون DB واقعی |
| اتصال خواندنی Prisma | `PrismaClientInitializationError / P1001`؛ دیتابیس از این محیط قابل اتصال نبود |
| `npx next build` | ناموفق، exit۱؛ دریافت هر چهار Google Font به خطای اتصال خورد؛ کامپایل کامل و تولید صفحات تأیید نشد |

اجرای نخست Vitest به ENOENT در temp مربوط به sandbox برخورد کرد؛ با TEMP/TMP داخل `.cache/launch-audit-temp` و `--maxWorkers=1` تکرار و موفق شد. این خطا defect کد گزارش نشده است. هشدارهای Vitest درباره __dirname در configLoader آینده و نادیده‌گرفتن esbuild در برابر oxc باقی ماندند، اما این اجراها را fail نکردند.

هیچ migration اجرا نشد و از خطای اتصال، نبودن ستون instagramHandle نتیجه گرفته نشده است. وضعیت migration سند ورودی همچنان نیازمند بررسی در محیط قابل اتصال است. اجرای مستقیم `next build` برای سنجش کامپایل انتخاب شد؛ دریافت Space Grotesk، IBM Plex Mono، Vazirmatn و Press Start 2P از Google Fonts ناموفق بود. این خطای شبکه محیط، defect منطق برنامه یا اثبات شکست build در production نیست؛ موفقیت build قبلی را هم تأیید نمی‌کند. برای build قابل تکرار، فونت محلی یا دسترسی شبکه معلوم در CI بررسی شود. مراحل کپی standalone در اسکریپت `npm run build` نیز به‌صورت مستقل تأیید نشده‌اند.

## ده اقدام اولویت‌دار پیش از لانچ

effort نسبی با فرض آشنایی با همین کد: S معمولاً کمتر از یک روز، M حدود۱–۳ روز، L چند روز یا بیشتر شامل بازآزمایی. این‌ها برآوردند و زمان تیم مشخص نشده است.

| اولویت | اقدام و خروجی قابل پذیرش | effort |
| --- | --- | --- |
| ۱ | بستن F01/F02/F03: scope فرزندان، whitelist نقش‌محور و گارد مستقل صفحه؛ تست دو نویسنده و مسیرهای قدیمی | M |
| ۲ | رفع F04 و تقویت ورود F14/F15: token باطل با update زنده نشود؛ ورود محدود و staff فقط پس از احراز قابل اتکا | M |
| ۳ | اصلاح F05/F06: unpublish واقعاً مخفی کند؛ draft variation در هیچ پاسخ عمومی یا sitemap نباشد | M |
| ۴ | gate انتشار مشترک در سرور و UI برای هر سه mode؛ audit همه ورودی‌های publish/approval؛ F07 | M |
| ۵ | یکپارچه‌کردن مالک state/save در ادیتور، رفع dirty حین save، هشدار Family و redo؛ F08/F09/F13 | L |
| ۶ | اصلاح قرارداد mapper→Cook و جرم Bread Builder؛ تست invariant و servings؛ F10/F11/F12/F25 | M |
| ۷ | اجرای مسیر واقعی influencer از ثبت تا ویرایش و تأیید؛ رفع ۴۰۰/۴۰۳ فرمول/author، حفظ handle و تست Club در صورت فعال‌بودن؛ F21/F23/F24 | M |
| ۸ | اتمیک و قابل retry کردن rollup، تثبیت معنای unique و grace tier؛ scheduler همراه alert؛ F16/F17/F18 | M |
| ۹ | تصحیح JSON-LD، سبک‌کردن snapshot و اندازه‌گیری cold/warm SQL و وزن JS روی staging؛ F19/F20 | L |
| ۱۰ | تکمیل runbook و env، HTTPS/هدر/health، backup offsite و drill؛ build و smoke روی DB آزمایشی به‌روز؛ F22 | M |

پس از این اقدامات، پایلوت محدود با۲–۳ اینفلوئنسر و بررسی دستی خروجی رسپی‌ها انجام شود. تصمیم لانچ عمومی به بسته‌شدن موارد قرمز، موفقیت سناریوهای پذیرش و شواهد staging وابسته باشد؛ تعداد تست سبز به‌تنهایی شرط کافی نیست.

## پرسش‌های باقی‌مانده

این پرسش‌ها مانع تکمیل بررسی کد نبودند؛ برای تأیید production و انتخاب rollout لازم‌اند:

1. Club/gating و پرداخت در لانچ اول فعال می‌شوند یا لانچ فقط محتوایی است؟ F23 در حالت فعال به مانع لانچ تبدیل می‌شود.
2. آیا ویرایش رسپی approved توسط creator باید دوباره review شود یا انتشار فوری تغییرات مجاز است؟ اکنون مسیرهای creator برخلاف مسیر partner سیاست واحدی ندارند.
3. میزبان production، تعداد process، proxy نهایی و اندازه/سهمیه connection pool چیست؟ بدون آن‌ها عدد ظرفیت یا نیاز قطعی Redis قابل دفاع نیست.
4. DB آزمایشی مستقل، اجرای ثبت‌شده cron و آخرین restore drill کجا در اختیار تیم اجراست؟ schema و EXPLAIN و آزمون زنده نیازمند آن محیط‌اند.
5. آیا ADMIN_EMAILS در production کاربرد دارد و آیا مالکیت ایمیل جایی خارج این مخزن تأیید می‌شود؟ اگر ندارد، حذف مسیر ارتقای خودکار ساده‌ترین گزینه است.
6. آیا index شدن مستقل انگلیسی در اهداف لانچ است یا فعلاً toggle انگلیسی برای کاربران کافی است؟ این تصمیم روی ساختار URL و metadata اثر دارد.
