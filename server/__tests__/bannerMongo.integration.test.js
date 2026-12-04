'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
require('../models/User');
const Banner = require('../models/Banner');
const Tenant = require('../models/Tenant');
const ApiKey = require('../models/ApiKey');
const service = require('../services/banner.service');
const { bannerInput } = require('../services/bannerOwnership');
const feed = require('../services/storefrontBanners.service');
const uri = process.env.DRINKSHARBOUR_TEST_MONGO_URI;
test('real MongoDB tenant banner lifecycle and API feed', { skip: !uri }, async t => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:\d+\/drinks_rest_test_[\w]+\?/);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Banner.init(); await ApiKey.init();
  const oid = () => new mongoose.Types.ObjectId();
  const tenant = { _id: oid(), name: 'Banner store', slug: 'banner-store', status: 'approved', subscriptionStatus: 'active', plan: 'pro' };
  const foreign = oid(), actor = oid();
  await Tenant.collection.insertMany([tenant, { ...tenant, _id: foreign, slug: 'foreign-store' }]);
  const req = { user: { _id: actor, role: 'tenant_owner', tenant: tenant._id } };
  const scope = { tenant: String(tenant._id) };
  const make = (title, overrides = {}) => bannerInput(req, { title, image: { url: 'https://example.com/banner.jpg' }, placement: 'home_hero', status: 'draft', ...overrides });
  // Raw collection insert — bypasses hooks so we can fabricate legacy
  // documents exactly as they exist in production today.
  const rawBanner = (title, overrides = {}) => ({
    title,
    slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${oid().toString().slice(-6)}`,
    type: 'promotional',
    placement: 'checkout',
    priority: 'medium',
    displayOrder: 0,
    image: { url: 'https://example.com/banner.jpg' },
    backgroundColor: '#FFFFFF',
    textColor: '#000000',
    overlayOpacity: 0,
    textAlignment: 'center',
    contentPosition: 'center',
    imageFit: 'contain',
    gradientIntensity: 100,
    blurIntensity: 100,
    deviceTargeting: { desktop: true, mobile: true, tablet: true },
    visibleTo: 'all',
    status: 'active',
    isActive: true,
    isScheduled: false,
    isGlobal: true,
    tags: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });
  let created;
  await t.test('create forces ownership, list statistics count own documents and edit/publish works', async () => {
    created = await service.createBanner(make('Owned banner', { tenant: foreign, isGlobal: true, notes: 'PRIVATE' }), actor);
    assert.equal(String(created.tenant._id), String(tenant._id)); assert.equal(created.isGlobal, false);
    assert.equal((await feed.listBanners(tenant)).length, 0);
    await service.updateBanner(created._id, { title: 'Edited banner' }, actor, scope);
    await service.updateBannerStatus(created._id, 'active', actor, scope);
    const list = await service.getAllBanners({ tenant: foreign }, scope);
    assert.equal(list.banners.length, 1); assert.equal(list.stats.total, 1);
    assert.equal((await feed.listBanners(tenant))[0].title, 'Edited banner');
  });
  await t.test('different stores can create banners with identical campaign titles', async () => {
    const input = make('Edited banner');
    input.tenant = foreign;
    const duplicate = await service.createBanner(input, actor);
    assert.notEqual(duplicate.slug, (await Banner.findById(created._id).lean()).slug);
    await service.deleteBanner(duplicate._id, { tenant: foreign });
  });
  const foreignBanner = await Banner.create({ title: 'Foreign', slug: 'foreign', tenant: foreign, isGlobal: true, status: 'active', image: { url: 'https://example.com/foreign' } });
  await t.test('detail/edit/clone/status/delete/bulk cannot touch another tenant', async () => {
    for (const operation of [() => service.getBannerById(foreignBanner._id, scope), () => service.updateBanner(foreignBanner._id, { title: 'Attack' }, actor, scope),
      () => service.cloneBanner(foreignBanner._id, actor, scope), () => service.updateBannerStatus(foreignBanner._id, 'paused', actor, scope), () => service.deleteBanner(foreignBanner._id, scope)]) {
      await assert.rejects(operation(), e => e.statusCode === 404);
    }
    await service.bulkUpdateBannerStatus([String(foreignBanner._id)], 'paused', actor, scope);
    assert.equal((await Banner.findById(foreignBanner._id).lean()).status, 'active');
  });
  await t.test('schedule/visibility/device feed excludes drafts, paused, future, expired and foreign banners', async () => {
    const now = new Date(), past = new Date(now.getTime() - 60000), future = new Date(now.getTime() + 60000);
    await Banner.collection.insertMany([
      { _id: oid(), tenant: tenant._id, slug: 'due', title: 'Due', image: { url: 'https://example.com/due' }, placement: 'home_hero', isActive: true, status: 'scheduled', isScheduled: true, startDate: past, endDate: future, visibleTo: 'all', deviceTargeting: { mobile: true, desktop: false } },
      ...[
        ['draft', { status: 'draft' }], ['paused', { status: 'paused' }], ['future', { isScheduled: true, startDate: future }], ['expired', { isScheduled: true, endDate: past }], ['vip', { visibleTo: 'vip' }], ['scheduled-without-dates', { status: 'scheduled', isScheduled: false }],
      ].map(([slug, values]) => ({ _id: oid(), tenant: tenant._id, slug, title: slug, image: { url: 'https://example.com/a' }, placement: 'home_hero', isActive: true, status: 'active', isScheduled: false, visibleTo: 'all', ...values })),
    ]);
    assert.deepEqual((await feed.listBanners(tenant, {}, now)).map(b => b.title).sort(), ['Due', 'Edited banner']);
    assert.deepEqual((await feed.listBanners(tenant, { device: 'desktop' }, now)).map(b => b.title), ['Edited banner']);
  });
  await t.test('clone resets to draft; pause removes public banner and deletion removes it', async () => {
    const cloned = await service.cloneBanner(created._id, actor, scope);
    assert.equal(cloned.status, 'draft'); assert.equal(cloned.isActive, false);
    await service.deleteBanner(cloned._id, scope);
    await service.updateBannerStatus(created._id, 'paused', actor, scope);
    assert.equal((await feed.listBanners(tenant)).some(b => b.title === 'Edited banner'), false);
  });
  await t.test('key-authenticated HTTP banner feed returns safe presentation fields', async () => {
    const issued = await require('../services/apiKey.service').issueKey(tenant, actor, { name: 'Website', scopes: ['storefront:read'] });
    const express = require('express'), app = express();
    app.use('/api/integrations/v1', require('../routes/storefrontIntegration.routes'));
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      const url = `http://127.0.0.1:${server.address().port}/api/integrations/v1/banners?placement=home_hero&device=mobile`;
      assert.equal((await fetch(url)).status, 401);
      const result = await fetch(url, { headers: { Authorization: 'Bearer ' + issued.secret } });
      assert.equal(result.status, 200);
      const body = await result.json(); assert.equal(body.data[0].title, 'Due');
      assert.doesNotMatch(JSON.stringify(body), /PRIVATE|createdBy|updatedBy|foreign-store|impressions|isGlobal/);
    } finally { await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve())); }
  });
  await t.test('placement feed ranks campaigns by priority weight, not alphabetically', async () => {
    // Same displayOrder on purpose — the tie-break must come from weight.
    // Before the fix, alphabetical descending ordered these medium, low, high.
    for (const priority of ['low', 'medium', 'high']) {
      await service.createBanner(make(`Weight ${priority}`, {
        placement: 'popup', priority, status: 'active', isActive: true, displayOrder: 0,
      }), actor);
    }
    const banners = await service.getActiveBannersForPlacement('popup', { tenant: String(tenant._id) });
    assert.deepEqual(banners.map((b) => b.priority), ['high', 'medium', 'low']);
    const tenantBanners = await feed.listBanners(tenant, { placement: 'popup' });
    assert.deepEqual(tenantBanners.map(b => b.priority), ['high', 'medium', 'low']);
  });

  await t.test('tenant feed respects the position, display order and explicit device opt-out', async () => {
    await Banner.collection.insertMany([
      rawBanner('First in footer', { tenant: tenant._id, placement: 'footer', displayOrder: 0, priorityWeight: 1, deviceTargeting: undefined, contentPosition: 'top-right' }),
      rawBanner('Urgent second in footer', { tenant: tenant._id, placement: 'footer', displayOrder: 1, priorityWeight: 4, deviceTargeting: { mobile: true } }),
      rawBanner('Desktop only in footer', { tenant: tenant._id, placement: 'footer', displayOrder: 0, priorityWeight: 4, deviceTargeting: { mobile: false } }),
    ]);
    const rows = await feed.listBanners(tenant, { placement: 'footer', device: 'mobile', limit: 2 });
    assert.deepEqual(rows.map(b => b.title), ['First in footer', 'Urgent second in footer']);
    assert.equal(rows[0].contentPosition, 'top-right');
    assert.equal(rows[0].deviceTargeting.mobile, true);
  });
  await t.test('device targeting filters the placement feed', async () => {
    const platformReq = { user: { _id: actor, role: 'super_admin' } };
    await service.createBanner(bannerInput(platformReq, {
      title: 'Desktop only promo', image: { url: 'https://example.com/banner.jpg' },
      placement: 'checkout', isGlobal: true, status: 'active', isActive: true,
      deviceTargeting: { desktop: true, mobile: false, tablet: false },
    }), actor);
    const all = await service.getActiveBannersForPlacement('checkout', {});
    assert.ok(all.some((b) => b.title === 'Desktop only promo'));
    const mobile = await service.getActiveBannersForPlacement('checkout', { device: 'mobile' });
    assert.ok(!mobile.some((b) => b.title === 'Desktop only promo'));
  });

  await t.test('authenticated-only campaigns hide from guests and show to identified viewers', async () => {
    const platformReq = { user: { _id: actor, role: 'super_admin' } };
    await service.createBanner(bannerInput(platformReq, {
      title: 'Members only perk', image: { url: 'https://example.com/banner.jpg' },
      placement: 'product_page', isGlobal: true, status: 'active', isActive: true,
      visibleTo: 'authenticated',
    }), actor);
    const guests = await service.getActiveBannersForPlacement('product_page', {});
    assert.ok(!guests.some((b) => b.title === 'Members only perk'));
    const authed = await service.getActiveBannersForPlacement('product_page', { visibleTo: 'authenticated' });
    assert.ok(authed.some((b) => b.title === 'Members only perk'));
  });
  await t.test('backfill script normalizes legacy priority weights', async () => {
    // Earlier blocks leave raw-inserted banners (which bypass schema
    // defaults, so they carry no priorityWeight) in the collection. Drop
    // them so the script's global modified count reflects exactly the
    // legacy documents under test.
    await Banner.collection.drop().catch(() => {});
    const inserted = await Banner.collection.insertMany([
      rawBanner('Legacy no weight', { priority: 'high' }),                       // field absent
      rawBanner('Legacy wrong weight', { priority: 'low', priorityWeight: 4 }),  // stale value
    ]);
    const { run } = require('../scripts/backfill-banner-priority-weight');
    const { modified } = await run();
    assert.equal(modified, 2);
    const fixed = await Banner.find({ _id: { $in: Object.values(inserted.insertedIds) } })
      .select('priority priorityWeight').lean();
    const byPriority = Object.fromEntries(fixed.map((b) => [b.priority, b.priorityWeight]));
    assert.deepEqual(byPriority, { high: 3, low: 1 });
  });
});
