import { existsSync } from "node:fs";
import { cp, mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import puppeteer from "puppeteer-core";
import { PrismaClient } from "@prisma/client";
import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";

const { env, databaseUrl, directUrl } = assertTestDatabaseReady();
const db = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } } });
const distDir = process.env.BYTE_NEXT_DIST_DIR ?? ".next-release";
const distRoot = path.resolve(process.cwd(), distDir);
if (!distRoot.startsWith(`${process.cwd()}${path.sep}`)) throw new Error("Release output must stay inside the project");
const serverFile = path.join(distRoot, "standalone", "server.js");
if (!existsSync(serverFile)) throw new Error("Build the release output before running this UI check");
const standaloneRoot = path.dirname(serverFile);
const standaloneBuildDir = path.join(standaloneRoot, path.basename(distRoot));
const staticSource = path.join(distRoot, "static");
const publicSource = path.join(process.cwd(), "public");
if (existsSync(staticSource)) {
  await mkdir(standaloneBuildDir, { recursive: true });
  await cp(staticSource, path.join(standaloneBuildDir, "static"), { recursive: true, force: true });
}
if (existsSync(publicSource)) await cp(publicSource, path.join(standaloneRoot, "public"), { recursive: true, force: true });

const chrome = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
if (!existsSync(chrome)) throw new Error("Chrome is not available at CHROME_PATH");
const password = env.BYTE_TEST_ACCOUNT_PASSWORD;
if (!password) throw new Error("Test account password is unavailable");
const slug = `package1-ui-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
const publicSlug = `${slug}-public`;
const origin = `http://localhost:${randomInt(32000, 60000)}`;
const server = spawn(process.execPath, [serverFile], {
  env: {
    ...env,
    NODE_ENV: "production",
    DATABASE_URL: databaseUrl.toString(),
    DIRECT_URL: directUrl,
    BYTE_DB_TARGET: "test",
    BYTE_DB_CONNECTION_LIMIT: "2",
    BYTE_NEXT_DIST_DIR: distDir,
    NEXTAUTH_URL: origin,
    NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
    ANALYTICS_SALT: randomBytes(32).toString("hex"),
    PORT: new URL(origin).port,
    HOSTNAME: "localhost",
  },
  stdio: "ignore",
  windowsHide: true,
});

const cookieHeader = (headers) => headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");

async function login() {
  const csrf = await fetch(`${origin}/api/auth/csrf`);
  if (!csrf.ok) throw new Error(`CSRF request failed: ${csrf.status}`);
  const { csrfToken } = await csrf.json();
  const response = await fetch(`${origin}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrf.headers) },
    body: new URLSearchParams({ identifier: "editor1@test.byte", password, csrfToken, callbackUrl: origin, json: "true" }),
  });
  const cookies = cookieHeader(response.headers);
  if (!cookies.includes("session-token")) throw new Error(`Test editor login failed: ${response.status}`);
  return cookies;
}

async function setLabelValue(page, pattern, value, tag = "input") {
  try {
    await page.waitForFunction((pattern, tag) => {
      const matcher = new RegExp(pattern, "i");
      return [...document.querySelectorAll("label")].some((label) => matcher.test(label.innerText) && label.querySelector(tag));
    }, { timeout: 15000 }, pattern, tag);
  } catch {
    const state = await page.evaluate(() => ({
      url: location.href,
      labels: [...document.querySelectorAll("label")].map((label) => label.innerText.trim()).slice(0, 15),
      body: document.body.innerText.slice(0, 700),
    }));
    throw new Error(`Form did not open: ${JSON.stringify(state)}`);
  }
  const changed = await page.evaluate(({ pattern, value, tag }) => {
    const matcher = new RegExp(pattern, "i");
    const label = [...document.querySelectorAll("label")].find((item) => matcher.test(item.innerText));
    const control = label?.querySelector(tag);
    if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement)) return false;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")?.set;
    setter?.call(control, value);
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, { pattern, value, tag });
  if (!changed) throw new Error(`Could not find form field for ${pattern}`);
}

async function clickMatchingButton(page, candidates) {
  const handle = await page.waitForFunction((texts) => [...document.querySelectorAll("button")].find((button) =>
    texts.some((text) => button.innerText.trim().includes(text))), { timeout: 15000 }, candidates);
  const element = handle.asElement();
  if (!element) throw new Error(`Button not found: ${candidates.join(" / ")}`);
  await element.click();
  await handle.dispose();
}

async function openNewCollectionForm(page) {
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt === 0) {
      await page.evaluate(() => {
        const button = [...document.querySelectorAll("button")].find((item) => /New collection|مجموعهٔ تازه/.test(item.innerText));
        button?.click();
      });
    } else {
      await clickMatchingButton(page, ["New collection", "مجموعهٔ تازه"]);
    }
    try {
      await page.waitForFunction(() => [...document.querySelectorAll("label")].some((label) =>
        /Persian title|عنوان فارسی/i.test(label.innerText) && label.querySelector("input")), { timeout: 1500 });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  const state = await page.evaluate(() => ({
    buttons: [...document.querySelectorAll("button")].map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })).filter((button) => /New collection|مجموعهٔ تازه/.test(button.text)),
    body: document.body.innerText.slice(0, 700),
  }));
  throw new Error(`New collection form did not open after retries: ${JSON.stringify(state)}`);
}

async function setContentType(page, value) {
  const selector = 'select[aria-label="Content type"], select[aria-label="نوع محتوا"]';
  const current = await page.$eval(selector, (select) => select.value).catch(() => null);
  if (current === null) throw new Error("Content type selector is missing");
  if (current !== value) {
    const searchResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/admin/playlists/search" && url.searchParams.get("type") === value;
    }, { timeout: 20000 });
    const selected = await page.select(selector, value);
    if (!selected.includes(value)) throw new Error("Content type could not be changed");
    const response = await searchResponse;
    if (!response.ok()) throw new Error(`Content search returned ${response.status()} for ${value}`);
  }
  const typePattern = value === "article" ? /Article|مقاله/i : value === "product" ? /Product|محصول/i : /Recipe|دستور/i;
  await page.waitForFunction(({ source }) => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    const result = section?.querySelector("ul button");
    const empty = /No matching content|محتوایی پیدا نشد/.test(section?.innerText ?? "");
    return Boolean(result && new RegExp(source, "i").test(result.innerText)) || empty;
  }, { timeout: 15000 }, { source: typePattern.source });
}

async function addFirstSearchResult(page) {
  const handle = await page.evaluateHandle(() => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    return section?.querySelector("ul button") ?? null;
  });
  const button = handle.asElement();
  if (!button) {
    const sectionText = await page.evaluate(() => [...document.querySelectorAll("section")]
      .find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText))?.innerText ?? "missing section");
    throw new Error(`Content search has no result to add: ${sectionText}`);
  }
  await button.click();
  await handle.dispose();
}

async function setContentQuery(page, type, query) {
  const selector = 'input[placeholder="Search by title or URL…"], input[placeholder="جست‌وجوی عنوان یا نشانی…"]';
  const searchResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/admin/playlists/search" && url.searchParams.get("type") === type && url.searchParams.get("q") === query;
  }, { timeout: 20000 });
  await page.locator(selector).fill(query);
  const response = await searchResponse;
  if (!response.ok()) throw new Error(`Content search returned ${response.status()} for ${type}`);
  const result = await response.json();
  if (!result.items?.length) throw new Error(`Test content was not returned for ${type} search`);
  await page.waitForFunction(() => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    return Boolean(section?.querySelector("ul button"));
  }, { timeout: 10000 });
}

const normalizeDigits = (value) => value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));

const fixtureRecipeSlug = `${slug}-recipe`;
const fixtureArticleSlug = `${slug}-article`;

let browser;
try {
  const [editor, vertical] = await Promise.all([
    db.user.findUnique({ where: { email: "editor1@test.byte" }, select: { id: true, role: true } }),
    db.vertical.findUnique({ where: { id: "cooking" }, select: { id: true } }),
  ]);
  if (!editor || editor.role !== "editor" || !vertical) throw new Error("Dedicated editor test fixtures are unavailable");
  await db.recipe.create({ data: {
    slug: fixtureRecipeSlug, verticalId: vertical.id, authorId: editor.id,
    titleFa: `دستور رابط ${slug}`, titleEn: `UI recipe ${slug}`,
    descriptionFa: "آزمون رابط", descriptionEn: "UI test",
    storyFa: [], storyEn: [], image: "/logo.svg", difficulty: "easy", prepMin: 1, cookMin: 1,
    published: false, approvalStatus: "pending", relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  await db.article.create({ data: {
    slug: fixtureArticleSlug, verticalId: vertical.id, authorId: editor.id,
    titleFa: `مقاله رابط ${slug}`, titleEn: `UI article ${slug}`,
    excerptFa: "آزمون رابط", excerptEn: "UI test", bodyFa: [], bodyEn: [], cover: "/logo.svg",
    publishDate: new Date(), published: false, relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  const publicRecipe = await db.recipe.findFirst({
    where: { published: true, approvalStatus: "approved", accessLevel: "public" },
    select: { id: true },
  });
  if (!publicRecipe) throw new Error("No approved public recipe is available for the collection viewport matrix");
  await db.contentPlaylist.create({ data: {
    slug: publicSlug,
    titleFa: `مجموعهٔ عمومی رابط ${slug}`,
    titleEn: `Public UI collection ${slug}`,
    descriptionFa: "مجموعهٔ موقت برای بررسی رابط عمومی.",
    descriptionEn: "Temporary collection for public interface verification.",
    kind: "recipe",
    layout: "ordered",
    published: true,
    items: { create: [{ position: 0, contentType: "recipe", contentId: publicRecipe.id, recipeId: publicRecipe.id }] },
    placements: { create: [
      { slot: "home", placementKey: "home", position: 9000, enabled: true },
      { slot: "index", placementKey: "index", position: 9000, enabled: true },
      { slot: "vertical", placementKey: "vertical:cooking", verticalId: "cooking", position: 9000, enabled: true },
    ] },
  } });
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (server.exitCode !== null) throw new Error(`Test server exited: ${server.exitCode}`);
    try { ready = (await fetch(`${origin}/api/auth/csrf`)).ok; } catch { /* server starting */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Test server did not become ready");

  const editorCookies = await login();
  browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars"],
  });
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  for (const pair of editorCookies.split(/;\s*/)) {
    const splitAt = pair.indexOf("=");
    if (splitAt > 0) await page.setCookie({ name: pair.slice(0, splitAt), value: pair.slice(splitAt + 1), url: origin });
  }

  const publicPage = await context.newPage();
  const viewportMatrix = [
    { width: 1440, height: 900, isMobile: false, hasTouch: false },
    { width: 390, height: 844, isMobile: true, hasTouch: true },
  ];
  for (const viewport of viewportMatrix) {
    await publicPage.setViewport(viewport);
    for (const lang of ["fa", "en"]) {
      for (const theme of ["light", "dark"]) {
        await publicPage.goto(`${origin}/playlists`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await publicPage.evaluate(({ lang, theme }) => {
          localStorage.setItem("byte:lang", lang);
          localStorage.setItem("byte-theme", theme);
          document.documentElement.setAttribute("data-theme", theme);
        }, { lang, theme });
        for (const route of ["/", "/playlists", "/worlds/cooking", `/playlists/${publicSlug}`]) {
          const response = await publicPage.goto(`${origin}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
          if (response?.status() !== 200) throw new Error(`Public collection route ${route} returned ${response?.status()}`);
          await publicPage.waitForFunction(({ lang, theme }) =>
            document.documentElement.lang === lang &&
            document.documentElement.dir === (lang === "fa" ? "rtl" : "ltr") &&
            document.documentElement.getAttribute("data-theme") === theme,
          { timeout: 10000 }, { lang, theme });
          const state = await publicPage.evaluate(({ lang, route, faTitle, enTitle }) => {
            const normalize = (value) => value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).toLocaleLowerCase();
            return {
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
            theme: document.documentElement.getAttribute("data-theme"),
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            hasCollection: normalize(document.body.innerText).includes(normalize(lang === "fa" ? faTitle : enTitle)),
            title: document.title,
            bodyStart: document.body.innerText.slice(0, 260),
            route,
            };
          }, { lang, route, faTitle: `مجموعهٔ عمومی رابط ${slug}`, enTitle: `Public UI collection ${slug}` });
          if (state.overflow || !state.hasCollection || state.theme !== theme || state.dir !== (lang === "fa" ? "rtl" : "ltr")) {
            throw new Error(`Public collection viewport matrix failed: ${JSON.stringify({ width: viewport.width, ...state })}`);
          }
        }
        console.log(`public collections: ${lang}/${theme}/${viewport.width}px; home, index, vertical, and detail passed`);
      }
    }
  }

  // The browser context shares localStorage across tabs. Restore the editor
  // check to the product default after the public language/theme matrix.
  await publicPage.evaluate(() => {
    localStorage.setItem("byte:lang", "fa");
    localStorage.setItem("byte-theme", "light");
  });

  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    await page.setViewport(viewport);
    const response = await page.goto(`${origin}/admin/playlists`, { waitUntil: "load", timeout: 30000 });
    if (response?.status() !== 200) throw new Error(`Editor collection page returned ${response?.status()}`);
    const state = await page.evaluate(() => ({
      path: location.pathname,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      hasPlaylistsNav: [...document.querySelectorAll("nav a")].some((link) => link.getAttribute("href") === "/admin/playlists"),
    }));
    if (state.path !== "/admin/playlists" || state.overflow || !state.hasPlaylistsNav) {
      throw new Error(`Editor panel check failed at ${viewport.width}px: ${JSON.stringify(state)}`);
    }
    console.log(`editor panel: ${viewport.width}px, no horizontal overflow, playlist navigation visible`);
  }

  await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
  await page.goto(`${origin}/admin/playlists`, { waitUntil: "load", timeout: 30000 });
  // A cached route can fire `load` before client hydration has attached React handlers.
  await new Promise((resolve) => setTimeout(resolve, 750));
  await openNewCollectionForm(page);
  await setLabelValue(page, "Persian title|عنوان فارسی", `آزمون رابط مجموعه ${slug}`);
  await setLabelValue(page, "English title|عنوان انگلیسی", `UI collection ${slug}`);
  await setLabelValue(page, "URL slug", slug);

  // Exercise an actual content search, addition, and ordering interaction.
  await setContentType(page, "recipe");
  await setContentQuery(page, "recipe", fixtureRecipeSlug);
  await addFirstSearchResult(page);
  await setContentType(page, "article");
  await setContentQuery(page, "article", fixtureArticleSlug);
  await addFirstSearchResult(page);
  const beforeReorder = await page.evaluate(() => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    const list = section?.querySelector("ol");
    return [...(list?.querySelectorAll("li") ?? [])].map((item) => {
      const detail = item.querySelector("span.min-w-0.flex-1")?.children[1]?.innerText.trim() ?? "";
      return {
        fa: item.querySelector('span[dir="rtl"]')?.innerText.trim() ?? "",
        en: detail.replace(/^(RECIPE|ARTICLE|PRODUCT)\s*·\s*/i, "").split(/\s*·\s*/)[0].trim(),
      };
    });
  });
  if (beforeReorder.length !== 2) throw new Error("The UI did not add both selected content types");
  const reorderLabels = await page.$$eval("button[aria-label]", (buttons) => buttons.map((button) => button.getAttribute("aria-label")).filter((label) => label?.includes("Move item")));
  if (!reorderLabels.some((label) => normalizeDigits(label ?? "") === "Move item 2 up")) throw new Error(`Reorder controls missing: ${JSON.stringify(reorderLabels)}`);
  await page.evaluate(() => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    section?.querySelector('ol li:nth-child(2) button[aria-label*="up"]')?.click();
  });
  const afterReorder = await page.evaluate(() => {
    const section = [...document.querySelectorAll("section")].find((item) => /Select and order content|انتخاب محتوا و ترتیب/.test(item.innerText));
    const list = section?.querySelector("ol");
    return [...(list?.querySelectorAll("li") ?? [])].map((item) => {
      const detail = item.querySelector("span.min-w-0.flex-1")?.children[1]?.innerText.trim() ?? "";
      return {
        fa: item.querySelector('span[dir="rtl"]')?.innerText.trim() ?? "",
        en: detail.replace(/^(RECIPE|ARTICLE|PRODUCT)\s*·\s*/i, "").split(/\s*·\s*/)[0].trim(),
      };
    });
  });
  if (afterReorder[0].fa !== beforeReorder[1].fa || afterReorder[1].fa !== beforeReorder[0].fa) throw new Error("UI reorder did not change the selected item order");

  await clickMatchingButton(page, ["Preview draft", "پیش‌نمایش پیش‌نویس"]);
  await page.waitForSelector('[role="dialog"][aria-modal="true"]', { timeout: 10000 });
  const previewText = await page.$eval('[role="dialog"]', (dialog) => dialog.innerText);
  const normalizedPreview = normalizeDigits(previewText);
  const previewHasTitle = normalizedPreview.includes(`UI collection ${slug}`) || normalizedPreview.includes(`آزمون رابط مجموعه ${slug}`);
  const previewMissingItems = afterReorder.filter((item) => !(item.fa && previewText.includes(item.fa)) && !(item.en && previewText.includes(item.en)));
  if (!previewHasTitle || previewMissingItems.length > 0) {
    throw new Error(`Private draft preview mismatch: ${JSON.stringify({ previewHasTitle, previewMissingItems, previewText })}`);
  }
  console.log("editor UI: create form, paginated content search, mixed selections, reorder, and private preview passed");

  const close = await page.$('button[aria-label="Close"], button[aria-label="بستن"]');
  if (!close) throw new Error("Preview close control is missing");
  await close.click();
  const saveResponsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/admin/playlists" && response.request().method() === "POST";
  }, { timeout: 20000 });
  await clickMatchingButton(page, ["Save draft", "ذخیرهٔ پیش‌نویس"]);
  const saveResponse = await saveResponsePromise;
  const saveResponseJson = await saveResponse.json().catch(() => ({}));
  if (!saveResponse.ok()) throw new Error(`Editor draft save API returned ${saveResponse.status()}: ${saveResponseJson.error ?? "unknown error"}; request=${JSON.stringify({ url: saveResponse.url(), origin: saveResponse.request().headers().origin, referer: saveResponse.request().headers().referer, fetchSite: saveResponse.request().headers()["sec-fetch-site"] })}`);
  let saved = null;
  for (let attempt = 0; attempt < 40 && !saved; attempt++) {
    saved = await db.contentPlaylist.findUnique({ where: { slug }, select: { published: true, createdById: true, items: { select: { id: true, position: true } } } });
    if (!saved) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const savedOwner = await db.user.findUnique({ where: { email: "editor1@test.byte" }, select: { id: true, role: true } });
  if (!saved || saved.published || !savedOwner || savedOwner.role !== "editor" || saved.createdById !== savedOwner.id || saved.items.length !== 2) {
    throw new Error("Saved UI collection did not persist as a private editor draft");
  }
  console.log("editor UI save: private draft persisted with two ordered items");
} finally {
  try { await db.contentPlaylist.deleteMany({ where: { slug } }); } catch { /* unique test slug, safe cleanup retry occurs on next run */ }
  try { await db.contentPlaylist.deleteMany({ where: { slug: publicSlug } }); } catch { /* public UI fixture cleanup */ }
  try { await db.article.deleteMany({ where: { slug: fixtureArticleSlug } }); } catch { /* fixture cleanup */ }
  try { await db.recipe.deleteMany({ where: { slug: fixtureRecipeSlug } }); } catch { /* fixture cleanup */ }
  if (browser) await browser.close().catch(() => {});
  server.kill();
  await db.$disconnect();
}
