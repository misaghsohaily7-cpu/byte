import { assertTestDatabaseReady } from "../prisma/test-db-safety.mjs";
import { PrismaClient } from "@prisma/client";
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";

// Start the server ourselves so credentials and writes cannot reach an unknown server.
const { env, databaseUrl, directUrl } = assertTestDatabaseReady();
const fixtureDb = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } } });
const port = randomInt(32000, 60000);
const origin = `http://127.0.0.1:${port}`;
const password = env.BYTE_TEST_ACCOUNT_PASSWORD;
const keepFixture = process.env.BYTE_KEEP_COLLECTION_FIXTURE === "1";
const distDir = process.env.BYTE_NEXT_DIST_DIR ?? ".next-release";
const server = spawn(process.execPath, [`${distDir}/standalone/server.js`], {
  env: { ...env, NODE_ENV: "production", DATABASE_URL: databaseUrl.toString(), DIRECT_URL: directUrl,
    BYTE_DB_TARGET: "test", BYTE_DB_CONNECTION_LIMIT: "2", PORT: String(port), HOSTNAME: "127.0.0.1",
    NEXTAUTH_URL: origin, NEXTAUTH_SECRET: randomBytes(32).toString("hex"), ANALYTICS_SALT: randomBytes(32).toString("hex") },
  stdio: "ignore", windowsHide: true,
});
const cookieHeader = (headers) => headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
const slug = `package1-http-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
const orderedSlug = `${slug}-ordered`;
const protectedBodyMarker = `PACKAGE1-PROTECTED-BODY-${randomBytes(8).toString("hex")}`;
const collectionIds = [];
let articleId = "";
let productId = "";

async function login(identifier) {
  const csrf = await fetch(`${origin}/api/auth/csrf`);
  if (!csrf.ok) throw new Error(`CSRF failed: ${csrf.status}`);
  const { csrfToken } = await csrf.json();
  const response = await fetch(`${origin}/api/auth/callback/credentials`, {
    method: "POST", redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrf.headers) },
    body: new URLSearchParams({ identifier, password, csrfToken, callbackUrl: origin, json: "true" }),
  });
  const cookies = cookieHeader(response.headers);
  if (!cookies.includes("session-token")) throw new Error(`Login failed for ${identifier}: ${response.status}`);
  return cookies;
}

async function call(path, { cookie, method = "GET", body, redirect = "follow" } = {}) {
  return fetch(`${origin}${path}`, {
    method,
    redirect,
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (server.exitCode !== null) throw new Error(`Test server exited: ${server.exitCode}`);
    try { ready = (await fetch(`${origin}/api/auth/csrf`)).ok; } catch { /* starting */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Test server did not become ready");
  const anonymous = await call("/api/admin/playlists");
  console.log(`anonymous: ${anonymous.status}`);
  if (![401, 403].includes(anonymous.status)) throw new Error("Anonymous access unexpectedly allowed");
  const admin = await login("admin1@test.byte");
  const editor = await login("editor1@test.byte");
  const otherEditor = await login("editor2@test.byte");
  const regular = await login("user4@test.byte");
  for (const [name, cookie, expected] of [["admin-panel", admin, 200], ["editor-panel", editor, 200]]) {
    const response = await call("/admin/playlists", { cookie, redirect: "manual" });
    console.log(`${name}: ${response.status}`);
    if (response.status !== expected) throw new Error(`Unexpected playlist panel status for ${name}`);
  }
  const regularPanel = await call("/admin/playlists", { cookie: regular, redirect: "manual" });
  const regularPanelHtml = await regularPanel.text();
  const regularPanelDenied = [302, 307, 401, 403].includes(regularPanel.status) ||
    (regularPanel.status === 200 && /Access denied|دسترسی ندارید|اجازهٔ دسترسی ندارید/i.test(regularPanelHtml));
  console.log(`regular-user-panel: ${regularPanel.status}; access denied: ${regularPanelDenied}`);
  if (!regularPanelDenied) throw new Error("Regular user was not denied at the playlist panel route");
  for (const [name, cookie, expected] of [["admin", admin, 200], ["editor", editor, 200], ["other-editor", otherEditor, 200], ["regular-user", regular, 403]]) {
    const response = await call("/api/admin/playlists", { cookie });
    console.log(`${name}: ${response.status}`);
    if (response.status !== expected) throw new Error(`Unexpected authorization status for ${name}`);
  }

  const search = await call("/api/admin/playlists/search?type=recipe&pageSize=40", { cookie: admin });
  if (!search.ok) throw new Error(`Recipe search failed: ${search.status}`);
  const recipes = await search.json();
  const recipe = recipes.items.find((item) => item.public);
  if (!recipe) throw new Error("No approved public test recipe is available for the collection fixture");
  // byte_test contains partner products only, with no approved partner. Create
  // a BYTE-owned out-of-stock fixture here so public visibility and the honest
  // stock state are exercised without depending on production-like seed data.
  const productFixture = await fixtureDb.product.create({ data: {
    slug: `${slug}-product`, nameFa: "محصول ناموجود آزمایشی", nameEn: "Out-of-stock test product",
    blurbFa: "محصول موقت برای آزمون مجموعه", blurbEn: "Temporary collection test product",
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
    published: true, statusFa: "published", statusEn: "published", approvalStatus: "approved",
    partnerId: null, inStock: false, stockQuantity: 0,
  } });
  productId = productFixture.id;
  const productSearch = await call(`/api/admin/playlists/search?type=product&q=${encodeURIComponent(productFixture.slug)}&pageSize=40`, { cookie: admin });
  if (!productSearch.ok) throw new Error(`Product search failed: ${productSearch.status}`);
  const products = await productSearch.json();
  const product = products.items.find((item) => item.id === productId);
  if (!product || !product.public || product.inStock !== false) throw new Error("Product search did not return the approved out-of-stock fixture correctly");

  const articleSlug = `${slug}-article`;
  const article = await fixtureDb.article.create({ data: {
    slug: articleSlug,
    verticalId: "cooking",
    titleFa: "مقالهٔ قفل‌شدهٔ آزمون مجموعه",
    titleEn: "Locked article collection verification",
    excerptFa: "خلاصهٔ عمومی مقالهٔ آزمایشی",
    excerptEn: "Public teaser for the test article",
    bodyFa: [protectedBodyMarker],
    bodyEn: [protectedBodyMarker],
    cover: "/placeholder.svg",
    publishDate: new Date(),
    published: true,
    accessLevel: "club",
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  articleId = article.id;
  const payload = {
    slug, titleFa: "مجموعهٔ آزمایشی بستهٔ اول", titleEn: "Package One Test Collection",
    descriptionFa: "مجموعهٔ موقت برای آزمون واقعی رابط.", descriptionEn: "Temporary collection for release UI verification.",
    kind: "mixed", layout: "grouped", published: false,
    placements: [
      { slot: "home", position: 9000, enabled: true },
      { slot: "index", position: 9000, enabled: true },
      { slot: "vertical", verticalId: "cooking", position: 9000, enabled: true },
    ],
    items: [
      { type: "article", contentId: article.id },
      { type: "product", contentId: product.id },
      { type: "recipe", contentId: recipe.id },
    ],
  };
  try {
    const created = await call("/api/admin/playlists", { cookie: editor, method: "POST", body: payload });
    if (created.status !== 201) throw new Error(`Editor draft creation failed: ${created.status} ${await created.text()}`);
    const collectionId = (await created.json()).id;
    collectionIds.push(collectionId);
    const ownerView = await call(`/api/admin/playlists/${collectionId}`, { cookie: editor });
    const otherView = await call(`/api/admin/playlists/${collectionId}`, { cookie: otherEditor });
    console.log(`editor-owned draft: ${ownerView.status}; other-editor: ${otherView.status}`);
    if (ownerView.status !== 200 || otherView.status !== 404) throw new Error("Editor ownership boundary failed");
    const ownerPanel = await call("/admin/playlists", { cookie: editor });
    const foreignPanel = await call("/admin/playlists", { cookie: otherEditor });
    const adminPanel = await call("/admin/playlists", { cookie: admin });
    const [ownerPanelHtml, foreignPanelHtml, adminPanelHtml] = await Promise.all([ownerPanel.text(), foreignPanel.text(), adminPanel.text()]);
    if (!ownerPanel.ok || !ownerPanelHtml.includes(payload.titleFa) || !foreignPanel.ok || foreignPanelHtml.includes(payload.titleFa) || !adminPanel.ok || !adminPanelHtml.includes(payload.titleFa)) {
      throw new Error("Playlist panel did not enforce editor ownership in the rendered UI");
    }
    console.log("panel list visibility: editor owner/admin see draft; non-owner editor does not");
    const hidden = await call(`/playlists/${slug}`);
    if (hidden.status !== 404) throw new Error(`Unpublished collection leaked: ${hidden.status}`);

    const published = await call(`/api/admin/playlists/${collectionId}`, {
      cookie: admin, method: "PATCH", body: { ...payload, published: true },
    });
    if (!published.ok) throw new Error(`Admin approval failed: ${published.status} ${await published.text()}`);
    for (const path of ["/", "/playlists", "/worlds/cooking", `/playlists/${slug}`]) {
      const page = await call(path);
      const html = await page.text();
      console.log(`${path}: ${page.status}; fixture visible: ${html.includes(payload.titleFa)}`);
      if (page.status !== 200 || !html.includes(payload.titleFa)) throw new Error(`Public placement/detail failed at ${path}`);
      if (path === `/playlists/${slug}`) {
        for (const [kind, title] of [["article", article.titleFa], ["product", product.titleFa], ["recipe", recipe.titleFa]]) {
          if (!html.includes(title)) throw new Error(`Public grouped ${kind} card did not render`);
        }
        if (!html.includes("ناموجود")) throw new Error("Out-of-stock product is missing its public availability label");
        if (!html.includes("دستورها") || !html.includes("مقاله‌ها") || !html.includes("محصولات")) throw new Error("Grouped collection headings did not render");
        if (html.includes(protectedBodyMarker)) throw new Error("Protected article body leaked into public HTML");
        console.log("grouped mixed cards: recipe/article/product rendered; protected article body omitted");
      }
    }

    const orderedPayload = { ...payload, slug: orderedSlug, titleFa: "مجموعهٔ مرتب آزمایشی", titleEn: "Ordered test collection", layout: "ordered", placements: [] };
    const orderedCreated = await call("/api/admin/playlists", { cookie: admin, method: "POST", body: { ...orderedPayload, published: true } });
    if (orderedCreated.status !== 201) throw new Error(`Admin ordered collection creation failed: ${orderedCreated.status} ${await orderedCreated.text()}`);
    const orderedId = (await orderedCreated.json()).id;
    collectionIds.push(orderedId);
    const orderedPage = await call(`/playlists/${orderedSlug}`);
    const orderedHtml = await orderedPage.text();
    if (orderedPage.status !== 200 || !orderedHtml.includes(orderedPayload.titleFa) ||
        !orderedHtml.includes(article.titleFa) || !orderedHtml.includes(product.titleFa) || !orderedHtml.includes(recipe.titleFa) ||
        orderedHtml.includes(protectedBodyMarker)) throw new Error("Ordered mixed collection HTML or protected-content boundary failed");
    console.log("ordered mixed cards: recipe/article/product rendered; protected article body omitted");
    if (keepFixture) console.log(`KEEP_FIXTURE=${slug}`);
  } finally {
    if (!keepFixture) {
      if (collectionIds.length) await fixtureDb.contentPlaylist.deleteMany({ where: { id: { in: collectionIds } } });
      if (articleId) await fixtureDb.article.deleteMany({ where: { id: articleId } });
      if (productId) await fixtureDb.product.deleteMany({ where: { id: productId } });
      console.log("temporary collection, article, and product fixtures removed from byte_test");
    }
  }
} finally {
  try {
    if (!keepFixture) {
      // Backstop cleanup for failures between fixture creation and the inner
      // collection flow. These slugs include a per-run timestamp and nonce.
      await fixtureDb.contentPlaylist.deleteMany({ where: { slug: { in: [slug, orderedSlug] } } });
      if (articleId) await fixtureDb.article.deleteMany({ where: { id: articleId } });
      if (productId) await fixtureDb.product.deleteMany({ where: { id: productId } });
    }
  } finally {
    server.kill();
    await fixtureDb.$disconnect();
  }
}
