/**
 * design-audit-screenshots.mjs — Phase 1 capture.
 *
 * Drives the system Chrome via puppeteer-core (no bundled browser). Two
 * authenticated browser contexts (editor for /admin, influencer for
 * /admin/creator) + one public context; full-page shots at 1920x1080 and
 * 375x812. Uses `waitUntil: "load"` + a settle delay (networkidle2 never
 * settles on this app).
 *
 * Run: node scripts/design-audit-screenshots.mjs
 */

import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = "http://localhost:3000";
const OUT = path.join(process.cwd(), "design-audit", "screenshots");
const LOG = path.join(process.cwd(), "design-audit", "capture.log");
const CHROME =
  process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PASSWORD = "ByteTest123!";

const log = (m) => {
  const line = `${new Date().toISOString()} ${m}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG, line + "\n");
  } catch {
    /* ignore */
  }
};

const PAGES = [
  { name: "home", url: "/", auth: null },
  { name: "recipes-list", url: "/recipes", auth: null },
  { name: "recipe-detail", url: "/recipes/napoletana-pizza", auth: null },
  { name: "shop", url: "/shop", auth: null },
  { name: "log", url: "/log", auth: null },
  { name: "club", url: "/club", auth: null },
  { name: "creator-profile", url: "/creators/chef_test", auth: null },
  { name: "admin-dashboard", url: "/admin", auth: "editor" },
  { name: "admin-recipes", url: "/admin/recipes", auth: "editor" },
  { name: "admin-editor", url: "/admin/recipes/napoletana-pizza/edit", auth: "editor" },
  { name: "creator-dashboard", url: "/admin/creator", auth: "influencer" },
  { name: "creator-wizard", url: "/admin/creator/recipes/new", auth: "influencer" },
];

const VIEWPORTS = [
  { key: "desktop", width: 1920, height: 1080, isMobile: false },
  { key: "mobile", width: 375, height: 812, isMobile: true },
];

const CREDS = { editor: "editor1@test.byte", influencer: "influencer1@test.byte" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * D3 — the app sets `[data-reveal]` sections to opacity:0 until scrolled
 * (GSAP ScrollTrigger), so a naive full-page shot shows false "voids". Emulate
 * reduced-motion (MotionRoot early-returns → everything visible) AND scroll
 * through once to trigger lazy images, then return to the top.
 */
async function settle(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let y = 0;
      const step = 500;
      const height = () => document.body.scrollHeight;
      const timer = setInterval(() => {
        y += step;
        window.scrollTo(0, y);
        if (y >= height()) {
          clearInterval(timer);
          resolve();
        }
      }, 50);
    });
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 250));
}

async function login(context, role) {
  const page = await context.newPage();
  try {
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${BASE}/login`, { waitUntil: "load", timeout: 30000 });
    await page.waitForSelector('input[type="email"]', { timeout: 15000 });
    await page.type('input[type="email"]', CREDS[role]);
    await page.type('input[type="password"]', PASSWORD);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 20000, polling: 250 });
  } catch (e) {
    log(`  login(${role}) warning: ${e.message}`);
  } finally {
    await page.close();
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LOG, "");
  const watchdog = setTimeout(() => {
    log("WATCHDOG exit");
    process.exit(2);
  }, 420000);

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars"],
  });
  log(`launched ${await browser.version()}`);

  const ctx = {
    public: await browser.createBrowserContext(),
    editor: await browser.createBrowserContext(),
    influencer: await browser.createBrowserContext(),
  };

  const results = [];
  const loggedIn = new Set();

  for (const p of PAGES) {
    const key = p.auth ?? "public";
    if (key !== "public" && !loggedIn.has(key)) {
      await login(ctx[key], key);
      loggedIn.add(key);
    }

    for (const vp of VIEWPORTS) {
      const page = await ctx[key].newPage();
      try {
        await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.isMobile, deviceScaleFactor: 1 });
        await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
        const res = await page.goto(`${BASE}${p.url}`, { waitUntil: "load", timeout: 30000 });
        await sleep(900);
        await settle(page);
        const status = res?.status() ?? null;
        if (status && status >= 400) log(`  ! ${p.name}-${vp.key} status ${status}`);
        if (status === 200 && p.auth) {
          const path2 = await page.evaluate(() => location.pathname);
          if (path2.startsWith("/login") || path2.startsWith("/admin/login")) log(`  ! ${p.name}-${vp.key} landed on login (${path2})`);
        }
        const file = path.join(OUT, `${p.name}-${vp.key}.png`);
        await page.screenshot({ path: file, fullPage: true });
        const bytes = fs.statSync(file).size;
        results.push({ file: `${p.name}-${vp.key}.png`, status, bytes });
        log(`  captured ${p.name}-${vp.key}.png (${status}) ${Math.round(bytes / 1024)}KB`);
      } catch (e) {
        log(`  FAILED ${p.name}-${vp.key}: ${e.message}`);
      } finally {
        await page.close();
      }
    }
  }

  await browser.close();
  fs.writeFileSync(
    path.join(process.cwd(), "design-audit", "capture-manifest.json"),
    JSON.stringify(results, null, 2),
  );
  clearTimeout(watchdog);
  log(`Done: ${results.length} screenshots → ${OUT}`);
})().catch((e) => {
  log(`CAPTURE FAILED: ${e.message}`);
  process.exitCode = 1;
});
