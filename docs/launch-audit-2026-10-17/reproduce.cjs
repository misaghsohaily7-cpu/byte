/* eslint-disable @typescript-eslint/no-require-imports -- This CommonJS audit harness injects require into transpiled CommonJS source. */
/* Read-only audit probes. Loads current TS source; all database access is stubbed.
 * Run from repository root: node docs/launch-audit-2026-10-17/reproduce.cjs
 * Assertions reproduce existing defects, not desired regression contracts.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
function loader(overrides = {}) {
  const cache = new Map();
  function load(name, from = path.join(root, 'audit.cjs')) {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    if (name === '@/lib/db') throw new Error('Audit refuses real database access');
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    let file = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : path.resolve(path.dirname(from), name);
    file = [file, file + '.ts', file + '.tsx', path.join(file, 'index.ts')].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!file) throw new Error('Unresolved audit import: ' + name);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} }; cache.set(file, mod);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX }
    }).outputText;
    new Function('require', 'module', 'exports', '__filename', '__dirname', code)(n => load(n, file), mod, mod.exports, file, path.dirname(file));
    return mod.exports;
  }
  return name => load(name);
}
const results = [];
const record = (id, observed) => results.push({ id, observed });
async function main() {
  const updates = [];
  const db = {
    $transaction: async fn => fn(db),
    recipe: {
      findUnique: async () => ({ tagSlugs: [], statusFa: 'published', statusEn: 'published' }),
      update: async args => { updates.push({ table: 'recipe', ...args }); return args.data; }
    },
    recipeVariation: { update: async args => { updates.push({ table: 'variation', ...args }); return args.data; } }
  };
  const repo = loader({ '@/lib/db': { db }, '@/lib/revalidate-content': { revalidateContent: () => [] } })('@/lib/repositories/recipes');
  await repo.updateAdminRecipe('owned-recipe', { variations: [{ id: 'foreign-variation', nameFa: 'changed' }] });
  assert.deepEqual(updates[0].where, { id: 'foreign-variation' });
  record('F01', { crossRecipeVariationUpdate: updates[0] });
  const familyRoute = loader({
    '@/lib/admin-guard': { requireRecipeAuthor: async () => ({ ok: true, userId: 'creator', role: 'influencer' }) },
    '@/lib/repositories/recipes': { getAdminRecipeByRef: async () => ({ id: 'owned-recipe', slug: 'owned' }), updateAdminRecipe: repo.updateAdminRecipe },
    '@/lib/repositories/users': { listAuthors: async () => [] },
    '@/lib/revalidate-content': { revalidateContent: () => [] }
  })('@/app/api/admin/recipes/[id]/edit/route');
  const body = { titleFa: 'عنوان', titleEn: 'Title', descriptionFa: '', descriptionEn: '', storyFa: '', storyEn: '', image: '',
    difficulty: 'easy', prepMin: 0, cookMin: 0, featured: false, published: true, isPro: false, authorId: null, verticalId: 'bakery',
    category: null, tagSlugs: [], restMin: null, videoUrl: null, safetyFa: null, safetyEn: null, whyWorksFa: null, whyWorksEn: null,
    nutritionJson: null, equipmentJson: null, tipsJson: null, careJson: null, scheduleJson: null, faqJson: null,
    troubleshootingJson: null, tempGuideJson: null, substitutionsJson: null, brewParamsJson: null, serveParamsJson: null,
    metaTitleFa: null, metaTitleEn: null, metaDescriptionFa: null, metaDescriptionEn: null };
  const response = await familyRoute.PUT(new Request('http://localhost/api/admin/recipes/owned/edit', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }), { params: Promise.resolve({ id: 'owned' }) });
  assert.equal(response.status, 200);
  const familyUpdate = updates.find(u => u.table === 'recipe');
  assert.equal(familyUpdate.data.published, true); assert.equal(familyUpdate.data.authorId, null);
  record('F02', { callerRole: 'influencer', status: response.status, privilegedFieldsWritten: { published: familyUpdate.data.published, authorId: familyUpdate.data.authorId } });
  const out = await repo.setRecipePublish('owned-recipe', 'all', 'unpublish');
  assert.equal(out.published, true);
  record('F05', out);

  const auth = loader({ '@/lib/db': { db: { user: { findUnique: async () => ({ sessionVersion: 9 }) } } } })('@/lib/auth');
  const renewed = await auth.authOptions.callbacks.jwt({ token: { id: 'user', sver: 1 }, trigger: 'update', session: {} });
  assert.equal(renewed.sver, 9);
  record('F04', { oldVersion: 1, liveVersion: 9, renewedVersion: renewed.sver });

  const variation = { id: 'draft-v', slug: 'draft', nameFa: 'draft', nameEn: 'draft', published: false,
    targetPieces: 4, targetWeightPerPieceG: 250, fermentHours: 0, fermentTempC: 22, fermentType: 'room',
    steps: [{ text_fa: 'unpublished text' }], items: [{ ingredientId: 'flour', bakersPct: 100, isFlour: true, isWater: false, unit: 'g' },
      { ingredientId: 'water', bakersPct: 60, isFlour: false, isWater: true, unit: 'g' }], measureMode: 'bakers' };
  const family = { slug: 'live-family', published: true, approvalStatus: 'approved', titleFa: 'title', titleEn: 'title',
    verticalId: 'bakery', servings: 4, storyFa: [], storyEn: [], variations: [variation], tags: [], author: null,
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [] };
  let recipeQuery;
  const data = loader({ '@/lib/db': { db: { recipe: { findFirst: async q => { recipeQuery = q; return family; } } } },
    '@/lib/settings': { isGatingEnabled: async () => false } })('@/data');
  const mapped = await data.getRecipeBySlug('live-family');
  assert.equal(recipeQuery.include.variations.where, undefined);
  assert.equal(mapped.variations[0].steps[0].text_fa, 'unpublished text');
  record('F06', { publicVariationSlugs: mapped.variations.map(v => v.slug), variationFilter: recipeQuery.include.variations.where ?? null });
  const pure = loader();
  const scaler = pure('@/lib/cook/scaler');
  const cook = { measureMode: mapped.variations[0].measure_mode ?? 'standard', servings: mapped.servings,
    targetPieces: 4, targetWeightPerPieceG: 250,
    rows: mapped.variations[0].formula.items.map(i => ({ ingredient: i.ingredient, amount: i.bakers_pct, unit: i.unit })) };
  const scaled = scaler.scaleIngredients(cook, { pieces: 4, weightPerPieceG: 250 });
  assert.equal(scaled.reduce((s, r) => s + r.scaled, 0), 160);
  record('F10', { storedMode: 'bakers', mappedMode: mapped.variations[0].measure_mode ?? null, cookMode: cook.measureMode,
    targetBatchG: 1000, actualBatchG: 160 });
  variation.measureMode = 'standard';
  const standard = await data.getRecipeBySlug('live-family');
  const servingResult = scaler.scaleIngredients({ ...cook, measureMode: 'standard', servings: standard.servings }, { servings: 2 });
  assert.equal(servingResult[0].scaled, 200);
  record('F11', { storedServings: 4, mappedServings: standard.servings ?? null, baseAmount: 100, targetServings: 2, actualAmount: servingResult[0].scaled, expectedAmount: 50 });

  const bread = pure('@/lib/bread-math');
  const rows = [{ key: 'flour', ingredientId: 'flour', nameFa: '', nameEn: '', type: 'flour', bakersPct: 100, isFlour: true, isWater: false, waterFactor: 0 },
    { key: 'water', ingredientId: 'water', nameFa: '', nameEn: '', type: 'water', group: 'LIQUIDS', bakersPct: 60, isFlour: false, isWater: true, waterFactor: 1 },
    { key: 'salt', ingredientId: 'salt', nameFa: '', nameEn: '', type: 'salt', bakersPct: 2, isFlour: false, isWater: false, waterFactor: 0 }];
  const totals = bread.computeBreadTotals(rows, { present: false }, { mode: 'total', totalG: 1000 });
  const receiptMass = totals.receipt.reduce((s, r) => s + r.grams, 0);
  assert.ok(Math.abs(receiptMass - 618.320610687) < 0.001);
  record('F12', { declaredDoughG: totals.totalDoughG, receiptMassG: receiptMass, expectedReceiptMassG: 1000 });
  const gate = pure('@/lib/editor/publish-blockers');
  const blockers = gate.calculatePublishBlockers({ titleFa: 'سوپ', titleEn: 'Soup', variation: {
    formula: [{ isFlour: false, bakersPct: 500 }], targetPieces: 1, targetWeightPerPieceG: 500, steps: [{ text_fa: 'بپزید' }] } });
  assert.ok(blockers.some(b => b.code === 'flour'));
  record('F07', { soupBlockers: blockers });

  const agg = pure('@/lib/analytics/aggregate');
  const opts = { today: new Date('2026-10-17T12:00:00Z'), days: 1, recipeTitles: new Map() };
  const raw = [{ entityType: 'creator', entityId: 'c', day: '2026-10-17', sessionHash: 'same', referrer: 'direct' },
    { entityType: 'recipe', entityId: 'r', day: '2026-10-17', sessionHash: 'same', referrer: 'direct' }];
  const preRollup = agg.buildCreatorAnalytics(raw, opts);
  const postRollup = agg.buildCreatorAnalyticsFromDaily(raw.map(r => ({ ...r, views: 1, uniqueVisitors: 1, topReferrers: [] })), opts);
  assert.equal(preRollup.uniqueVisitors, 1); assert.equal(postRollup.uniqueVisitors, 2);
  record('F17', { beforeRollupUnique: preRollup.uniqueVisitors, afterRollupUnique: postRollup.uniqueVisitors });

  const tierUser = { id: 'creator', activityTier: 'gold', tierGraceUntil: new Date('2026-10-01T00:00:00Z') };
  let signalTier = 'gold';
  const batch = loader({ '@/lib/db': { db: { user: { findMany: async () => [tierUser],
    update: async ({ data }) => { Object.assign(tierUser, data); return tierUser; } } } },
    '@/lib/tiers/tier-helpers': { gatherTierSignals: async () => ({ recipeCount: 15, totalViews: 10000, isVerified: signalTier === 'gold', recent30: 1, recent90: 3, accountAgeDays: 100 }) }
  })('@/lib/tiers/calculate-tiers');
  await batch.calculateAllTiers(new Date('2026-10-17T00:00:00Z'));
  const retainedDeadline = tierUser.tierGraceUntil;
  assert.notEqual(retainedDeadline, null);
  signalTier = 'silver';
  await batch.calculateAllTiers(new Date('2026-10-18T00:00:00Z'));
  assert.equal(tierUser.activityTier, 'silver');
  record('F18', { recoveredDayGraceStillSet: retainedDeadline, nextDayTier: tierUser.activityTier, expectedNewGrace: 'gold retained for new 30-day grace' });

  const save = pure('@/lib/editor/save-state');
  let state = save.saveReducer(save.INITIAL_SAVE_STATE, { type: 'EDIT' });
  state = save.saveReducer(state, { type: 'SAVE_START' });
  state = save.saveReducer(state, { type: 'EDIT' });
  state = save.saveReducer(state, { type: 'SAVE_OK', at: 1 });
  // Mirrors recipe-editor.tsx success callback; this is a model, not a browser test.
  const autosaveDirty = false;
  record('F08-model', { reducerStatus: state.status, autosaveDirty, tickerWouldRun: autosaveDirty && state.status !== 'saving' });

  const { UndoStack } = pure('@/lib/editor/undo-stack');
  const stack = new UndoStack(); stack.push('A', 'a'); stack.push('B', 'b');
  let snapshot = 'C', redoCache;
  redoCache = snapshot; snapshot = stack.undo().snapshot;
  redoCache = snapshot; snapshot = stack.undo().snapshot;
  stack.redo(); snapshot = redoCache; redoCache = null;
  record('F09-model', { snapshotAfterOneRedo: snapshot, bridgeCanRedo: redoCache !== null, stackCanRedo: stack.canRedo() });
  assert.equal(stack.canRedo(), true);

  const jsonld = pure('@/lib/seo/jsonld');
  const ld = jsonld.buildRecipeJsonLd({ family: { slug: 'soup', title_fa: 'سوپ', title_en: 'Soup', image: '/soup.svg',
    prep_min: 0, cook_min: 10, servings: 4, nutrition: { calories: 100 } },
    variation: { slug: 'classic', name_fa: 'اصلی', name_en: 'Classic', formula: { target: { pieces: 1, weight_per_piece_g: 100 },
      items: [{ name_fa: 'آب', name_en: 'Water', bakers_pct: 500 }, { name_fa: 'روغن', name_en: 'Oil', bakers_pct: 2 }] }, steps: [] },
    lang: 'en', baseUrl: 'https://byte.food' });
  assert.ok('calorie' in ld.nutrition); assert.equal(ld.nutrition.calories, undefined);
  record('F19', { storedStandardAmounts: ['500 ml Water', '2 tbsp Oil'], emittedIngredients: ld.recipeIngredient, emittedNutrition: ld.nutrition });
  const nutrition = pure('@/lib/recipe-nutrition').computeRecipeNutrition({ measureMode: 'standard', servings: 1,
    targetPieces: 1, targetWeightPerPieceG: 100, rows: [{ ingredientId: 'food', amount: 100, unit: 'g' }],
    facts: [{ id: 'food', caloriesPer100g: 200, proteinPer100g: null, carbsPer100g: null, fatPer100g: null, fiberPer100g: null }] });
  assert.equal(nutrition.coverage.covered, 1); assert.equal(nutrition.proteinG, 0);
  record('F25', { coverage: nutrition.coverage, sourceProtein: null, displayedProteinG: nutrition.proteinG });

  let profilePatch;
  const profileRoute = loader({
    '@/lib/admin-guard': { requirePanelOrInfluencer: async () => ({ ok: true, userId: 'creator', role: 'influencer' }) },
    '@/lib/repositories/users': { isInfluencerRole: r => r === 'influencer',
      getUserProfile: async () => ({ instagramHandle: 'existing_handle' }), isInstagramHandleTaken: async () => false,
      updateUserProfile: async (_, patch) => { profilePatch = patch; return patch; },
      resetVerificationForHandleChange: async () => {}, runHandleCheck: async () => {} },
    '@/lib/repositories/taxonomy': { verticalExists: async () => true },
    '@/lib/revalidate-content': { revalidateContent: () => [] }, 'next/cache': { revalidatePath() {} }
  })('@/app/api/admin/creator/profile/route');
  const profileResponse = await profileRoute.PUT(new Request('http://localhost/api/admin/creator/profile', {
    method: 'PUT', body: JSON.stringify({ bioFa: 'توضیح تازه' }), headers: { 'Content-Type': 'application/json' }
  }));
  assert.equal(profileResponse.status, 200); assert.equal(profilePatch.instagramHandle, null);
  record('F21', { requestFields: ['bioFa'], resultingHandle: profilePatch.instagramHandle });
  console.log(JSON.stringify({ sourceCommit: 'f10353a', database: 'fully stubbed; no connections', probes: results }, null, 2));
}
main().catch(e => { console.error(e.stack); process.exitCode = 1; });
