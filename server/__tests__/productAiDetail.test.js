const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Messages } = require('@anthropic-ai/sdk/resources/messages');

process.env.ANTHROPIC_API_KEY ||= 'test-product-ai';
const Brand = require('../models/Brand');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const {
  generateDescription,
  generateProductDetails,
  generateMetaDescription,
  generateSeo,
  generateSeoH1,
  generateTastingNose,
  generateFlavorProfile,
  generateServingTemperature,
  generateBeverageInfo,
  generateCaskType,
  generateDietary,
  generateTags,
} = require('../controllers/gemini.controller');
const { clearResearchCache } = require('../services/productResearch.service');

const input = { name: 'Example Single Malt', type: 'whiskey' };
const details = {
  shortDescription: 'An oak-matured single malt.',
  description: 'An oak-matured whisky with documented apple notes.',
};

function stubResearch(t, extraFacts = {}) {
  clearResearchCache();
  t.mock.method(Messages.prototype, 'stream', () => ({
    finalMessage: async () => ({
      content: [
        {
          type: 'web_search_tool_result',
          content: [{
            type: 'web_search_result',
            title: 'Example Distillery',
            url: 'https://producer.example/single-malt',
          }],
        },
        {
          type: 'text',
          text: JSON.stringify({ found: true, abv: 43, officialTastingNotes: { nose: 'baked apple' }, ...extraFacts }),
        },
      ],
    }),
  }));
}

async function invoke(handler, body = input) {
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
  await handler({ body }, res, (error) => { if (error) throw error; });
  return res;
}

test('full product generation asks for distinct source-backed copy at medium effort', async (t) => {
  stubResearch(t);
  for (const model of [Category, SubCategory]) {
    t.mock.method(model, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  }
  let sent;
  t.mock.method(Messages.prototype, 'create', async (params) => {
    sent = params;
    return { content: [{ type: 'text', text: JSON.stringify({
      ...details, type: 'whiskey', abv: 99,
      metaTitle: 'Example Single Malt', seoH1: 'Example Single Malt Whisky',
      metaDescription: 'Shop Example Single Malt on DrinksHarbour. This oak-matured whisky has a baked apple nose.',
    }) }] };
  });

  const { payload } = await invoke(generateProductDetails);
  assert.equal(sent.output_config.effort, 'medium');
  assert.match(sent.messages[0].content, /3–4 short paragraphs/);
  assert.match(sent.messages[0].content, /baked apple/);
  assert.equal(payload.data.abv, 43);
  assert.equal(payload.data.metaTitle, 'Buy Example Single Malt');
  assert.match(payload.data.metaDescription, /baked apple nose/);
  assert.equal(payload.data.seoH1, 'Example Single Malt Whisky');
  assert.equal(payload.data.description, details.description);
});

test('standalone description uses sourced facts even before a full draft has run', async (t) => {
  stubResearch(t);
  let sent;
  t.mock.method(Messages.prototype, 'create', async (params) => {
    sent = params;
    return { content: [{ type: 'text', text: JSON.stringify(details) }] };
  });

  const brandId = '507f1f77bcf86cd799439011';
  t.mock.method(Brand, 'findById', () => ({
    select: () => ({ lean: async () => ({ name: 'Example Distillery' }) }),
  }));

  const { payload } = await invoke(generateDescription, { ...input, brand: brandId });
  assert.equal(sent.output_config.effort, 'medium');
  assert.match(sent.messages[0].content, /baked apple/);
  assert.match(sent.messages[0].content, /by Example Distillery/);
  assert.ok(!sent.messages[0].content.includes(brandId));
  assert.equal(payload.data.description, details.description);
});

test('incomplete description output returns a failure instead of generic replacement copy', async (t) => {
  stubResearch(t);
  t.mock.method(Messages.prototype, 'create', async () => ({
    stop_reason: 'max_tokens',
    content: [{ type: 'text', text: '{"description":"partial"}' }],
  }));

  const res = await invoke(generateDescription);
  assert.equal(res.statusCode, 502);
  assert.equal(res.payload.success, false);
  assert.equal(res.payload.data, undefined);
});

test('combined SEO reads product facts and generates all four fields at medium effort', async (t) => {
  stubResearch(t);
  let sent;
  t.mock.method(Messages.prototype, 'create', async (params) => {
    sent = params;
    return { content: [{ type: 'text', text: JSON.stringify({
      metaTitle: 'Example Single Malt | DrinksHarbour',
      seoH1: 'Example Single Malt Whisky',
      metaDescription: 'Explore Example Single Malt, with a baked apple nose.',
      keywords: ['Example Single Malt', 'example single malt', 'buy example whisky nigeria'],
    }) }] };
  });

  const { payload } = await invoke(generateSeo, { ...input, subType: 'Single malt', originCountry: 'Scotland' });
  assert.equal(sent.output_config.effort, 'medium');
  assert.match(sent.messages[0].content, /baked apple/);
  assert.match(sent.messages[0].content, /Scotland/);
  assert.deepEqual(payload.data, {
    metaTitle: 'Buy Example Single Malt',
    seoH1: 'Example Single Malt Whisky',
    metaDescription: 'Explore Example Single Malt, with a baked apple nose.',
    metaKeywords: ['example single malt', 'buy example whisky nigeria'],
  });
});

test('standalone meta descriptions stay intact when the model writes a short snippet', async (t) => {
  stubResearch(t);
  const copy = 'Example Single Malt offers a baked apple nose. Explore it at DrinksHarbour.';
  let sent;
  t.mock.method(Messages.prototype, 'create', async (params) => {
    sent = params;
    return { content: [{ type: 'text', text: JSON.stringify({ metaDescription: copy }) }] };
  });
  const { payload } = await invoke(generateMetaDescription);
  assert.equal(sent.output_config.effort, 'medium');
  assert.equal(payload.data.metaDescription, copy);
});

test('SEO provider failure returns no replacement metadata', async (t) => {
  stubResearch(t);
  t.mock.method(Messages.prototype, 'create', async () => { throw new Error('429 quota exceeded'); });
  for (const handler of [generateSeo, generateMetaDescription]) {
    const res = await invoke(handler);
    assert.equal(res.statusCode, 502);
    assert.equal(res.payload.success, false);
    assert.equal(res.payload.data, undefined);
  }
});

test('standalone tasting notes use exact-product research and medium effort', async (t) => {
  stubResearch(t);
  let request;
  t.mock.method(Messages.prototype, 'create', async (params) => {
    request = params;
    return { content: [{ type: 'text', text: '{"nose":["Baked apple","Baked apple"]}' }] };
  });
  const { payload } = await invoke(generateTastingNose);
  assert.equal(request.output_config.effort, 'medium');
  assert.match(request.messages[0].content, /baked apple/);
  assert.deepEqual(payload.data.nose, ['Baked apple']);
  assert.equal(payload.sources.length, 1);
});

test('individual serving and tag actions reject incomplete results without replacement values', async (t) => {
  stubResearch(t);
  t.mock.method(Messages.prototype, 'create', async () => ({
    content: [{ type: 'text', text: '{}' }],
  }));
  for (const handler of [generateServingTemperature, generateTags]) {
    const res = await invoke(handler);
    assert.equal(res.statusCode, 502);
    assert.equal(res.payload.data, undefined);
  }
});

test('individual fact actions return documented serving, finishing and dietary details', async (t) => {
  stubResearch(t, {
    standardSizes: ['0.7 L'],
    servingSize: '25 ml',
    servingsPerContainer: 28,
    caskType: 'ex-bourbon',
    caskFinish: 'Oloroso sherry casks',
    isDietary: { vegan: true, organic: 'unknown', glutenFree: false },
  });

  const beverage = (await invoke(generateBeverageInfo)).payload;
  assert.deepEqual(beverage.data.standardSizes, ['700ml']);
  assert.equal(beverage.data.servingSize, '25 ml');
  assert.equal(beverage.data.servingsPerContainer, 28);
  assert.equal((await invoke(generateCaskType)).payload.data.finish, 'Oloroso sherry casks');
  assert.deepEqual((await invoke(generateDietary)).payload.data.isDietary, { vegan: true, glutenFree: false });
});

test('individual tasting does not guess when the producer did not document that note', async (t) => {
  stubResearch(t, { officialTastingNotes: { palate: 'ripe pear' } });
  const create = t.mock.method(Messages.prototype, 'create', async () => assert.fail('Unexpected copy request'));
  const res = await invoke(generateTastingNose);
  assert.equal(res.statusCode, 422);
  assert.equal(res.payload.data, undefined);
  assert.equal(create.mock.callCount(), 0);
});

test('the main product draft includes the same verified details as individual actions', async (t) => {
  stubResearch(t, {
    abv: 0,
    servingSize: '25 ml',
    servingsPerContainer: 28,
    caskFinish: 'Sherry casks',
    isDietary: { vegan: false },
    nutritionalInfo: { sugar: 0, protein: 'unknown', fat: '1–2 g' },
  });
  for (const model of [Category, SubCategory]) {
    t.mock.method(model, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  }
  t.mock.method(Messages.prototype, 'create', async () => ({
    content: [{ type: 'text', text: JSON.stringify({
      ...details, isAlcoholic: true, isDietary: { organic: true },
      nutritionalInfo: { sugar: 8, protein: 4 },
      tastingNotes: { palate: ['unconfirmed'] },
      tags: ['Single Malt', 'single malt'],
    }) }],
  }));

  const { payload: { data } } = await invoke(generateProductDetails);
  assert.equal(data.servingSize, '25 ml');
  assert.equal(data.servingsPerContainer, 28);
  assert.equal(data.finish, 'Sherry casks');
  assert.equal(data.isAlcoholic, false);
  assert.equal(data.proof, 0);
  assert.deepEqual(data.isDietary, { vegan: false });
  assert.deepEqual(data.nutritionalInfo, { sugar: 0 });
  assert.deepEqual(data.tastingNotes.nose, ['baked apple']);
  assert.deepEqual(data.tastingNotes.palate, []);
  assert.deepEqual(data.tags, ['single malt']);
});

test('AI flavor results use values that the Product model can save', async (t) => {
  stubResearch(t);
  t.mock.method(Messages.prototype, 'create', async () => ({
    content: [{ type: 'text', text: '{"flavorProfile":["fig","cloves","sugar","pepper"]}' }],
  }));
  const { payload } = await invoke(generateFlavorProfile);
  assert.deepEqual(payload.data.flavorProfile, ['fig', 'clove', 'sweet', 'peppery']);
});

test('product SEO turns a bare beverage title into a shopping title and keeps complete snippet sentences', async (t) => {
  stubResearch(t);
  const name = 'SKYY Infusions Citrus Flavoured Vodka';
  const snippet = 'Shop SKYY Infusions Citrus Flavoured Vodka on DrinksHarbour and find a citrus vodka for your next cocktail.';
  t.mock.method(Messages.prototype, 'create', async () => ({
    content: [{ type: 'text', text: JSON.stringify({
      metaTitle: name,
      seoH1: name + ', 35% ABV',
      metaDescription: snippet + ' A second sentence is far too long to fit in the remaining search preview without getting cut off.',
      keywords: ['skyy citrus vodka'],
    }) }],
  }));

  const { payload } = await invoke(generateSeo, { name, type: 'vodka' });
  assert.equal(payload.data.metaTitle, 'Buy ' + name);
  assert.equal(payload.data.seoH1, name);
  assert.equal(payload.data.metaDescription, snippet);
});


test('individual H1 generation only asks for a heading and preserves named strength expressions', async (t) => {
  stubResearch(t);
  const name = 'Example Cask Strength Whisky';
  let prompt;
  t.mock.method(Messages.prototype, 'create', async (request) => {
    prompt = request.messages[0].content;
    return { content: [{ type: 'text', text: JSON.stringify({ seoH1: name + ', 56% ABV' }) }] };
  });

  const { payload } = await invoke(generateSeoH1, { name, type: 'whiskey' });
  assert.match(prompt, /keys: seoH1\./);
  assert.doesNotMatch(prompt, /metaDescription:/);
  assert.deepEqual(payload.data, { seoH1: name + ', 56% ABV' });
});
