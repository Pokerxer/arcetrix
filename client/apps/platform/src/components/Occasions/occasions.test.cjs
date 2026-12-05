const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = Module.createRequire(path.resolve(__dirname, '../../../../admin/package.json'))('jsdom');
const sourceRoot = path.resolve(__dirname, '../..');

function load(relative, mocks = {}) {
  const cache = new Map();
  function read(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const m = new Module(filename, module); m.paths = module.paths; cache.set(filename, m);
    m.require = request => {
      if (request in mocks) return mocks[request];
      if (request === '@/context/AuthContext') return { useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { role: 'customer' } }) };
      if (request === '@/lib/fetchWithAuth') return { fetchWithAuth: (...args) => global.fetch(...args) };
      if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
      if (request === '@/app/fonts') return { fraunces: { className: 'test-display-font' } };
      if (request.startsWith('@/') || request.startsWith('.')) {
        const base = request.startsWith('@/') ? path.join(sourceRoot, request.slice(2)) : path.resolve(path.dirname(filename), request);
        return read([base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find(file => fs.existsSync(file) && fs.statSync(file).isFile()) || base);
      }
      return require(request);
    };
    m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
    return m.exports;
  }
  return read(path.join(sourceRoot, relative));
}

test('occasion hub serves every guide and one main heading before client interaction', () => {
  const page = load('app/occasions/page.tsx');
  const html = renderToStaticMarkup(React.createElement(page.default));
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  for (const href of ['/occasions/weddings', '/occasions/corporate', '/occasions/house-parties', '/occasions/gifting', '/bulk-drinks', '/contact']) assert(html.includes(`href="${href}"`), href);
  assert.match(html, /id="occasion-planner"/);
  assert.match(html, /How the planner works/);
  assert.match(html, /<noscript>/);
  assert(String(page.metadata.alternates.canonical).endsWith('/occasions'));
  assert(page.metadata.description.length <= 160);
});

test('occasion hub gives shoppers direct storefront links before the shared brief', () => {
  const page = load('app/occasions/page.tsx');
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(page.default)));
  try {
    const document = dom.window.document;
    const hero = document.querySelector('header');
    assert.equal(hero.querySelector('a[href="#occasion-explorer"]').textContent.trim(), 'Shop by occasion');
    assert.equal(hero.querySelector('a[href="#occasion-planner"]').textContent.trim(), 'Send a drinks brief');

    const explorer = document.getElementById('occasion-explorer');
    for (const [path, action, asset] of [
      ['weddings', 'Shop wedding drinks', 'wedding-drinks-abuja.webp'],
      ['house-parties', 'Shop party drinks', 'party-drinks-abuja.webp'],
      ['gifting', 'Shop drinks gifts', 'drinks-gifting-abuja.webp'],
    ]) {
      const link = [...explorer.querySelectorAll(`a[href="/occasions/${path}"]`)]
        .find(candidate => candidate.textContent.trim() === action);
      assert(link, action);
      assert(link.closest('article').querySelector(`img[src*="${asset}"]`), asset);
    }
    assert(explorer.querySelector('a[href="/occasions/corporate"]'));
    assert(explorer.querySelector('a[href="/occasions/house-parties/birthday"]'));
  } finally { dom.window.close(); }
});

test('wizard completes with no network sends before the explicit submit',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/occasions?occasion=corporate'});
 const prior={window:global.window,document:global.document,fetch:global.fetch,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 let requests=0;global.fetch=async()=>{requests++;throw Error('No sends before the explicit submit');};
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 const setValue=(element,value)=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(element,value);element.dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
 const button=text=>[...document.querySelectorAll('button')].find(candidate=>candidate.textContent.trim()===text);
 const cartMocks={'next/navigation':{useRouter:()=>({push:()=>{}})},'@/context/CartContext':{useCart:()=>({cartState:{cartArray:[]},addToCart:()=>({success:true}),updateQuantity:()=>{}})}};
 try{await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/OccasionWizard.tsx',cartMocks).default)));
  // deep link pre-selects the occasion (custom dropdown with a hidden input)
  assert.equal(document.getElementById('wizard-occasion').value, 'corporate');
  // the extended celebrations are offered — open the dropdown and check the panel
  await React.act(async()=>document.querySelector('[data-occasion-select] button').click());
  assert([...document.querySelectorAll('[data-occasion-option]')].some(option => option.getAttribute('data-occasion-option') === 'engagement'));
  // the event step owns the guest count now
  // close the dropdown before continuing
  await React.act(async()=>document.querySelector('[data-occasion-select] button').click());
  setValue(document.getElementById('wizard-event-guests'),'60');
  setValue(document.getElementById('wizard-city'),'Abuja');
  const range=document.getElementById('wizard-budget-range');
  Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype,'value').set.call(range,'₦1,000,000 – ₦2,000,000');
  range.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
  await React.act(async()=>button('Continue').click());
  // the estimate sidebar stays off the event and guests steps
  setValue(document.getElementById('wizard-children'),'10');
  setValue(document.getElementById('wizard-hours'),'4');
  // the corporate preset shared the guests: all-adult, 55% men, 65% drinkers
  assert.equal(document.getElementById('wizard-children').value,'10');
  assert.equal(document.getElementById('wizard-men').value,'55');
  assert.equal(document.getElementById('wizard-alcohol').value,'65');
  await React.act(async()=>button('Continue').click());
  // NEW types step: five type cards, all unselected; picking one preselects
  // its usual drinks and scopes the categories step
  assert(document.body.textContent.includes('Drink types'));
  assert(document.body.textContent.includes('brandy'), 'spirits blurb names brandy & cognac');
  const typeCards = [...document.querySelectorAll('button[aria-pressed]')].filter(candidate => candidate.textContent.includes('drinks inside'));
  assert.equal(typeCards.length, 5, 'one card per type');
  assert.equal(typeCards.filter(candidate => candidate.getAttribute('aria-pressed') === 'true').length, 0, 'types start unselected');
  const beerType = typeCards.find(candidate => candidate.textContent.includes('Beer & cider'));
  assert(beerType, 'beer & cider type present');
  await React.act(async()=>beerType.click());
  assert.equal(beerType.getAttribute('aria-pressed'), 'true');
  assert(document.body.textContent.includes('Every celebration needs water'), 'non-alcoholic reminder until that type is chosen');
  // the automatic guest plan summarises per TYPE on this step, not per drink
  assert(document.body.textContent.includes('Beer & cider'), 'type row in the sidebar');
  assert(!document.body.textContent.includes('Beer & lager'), 'no per-drink rows before categories are refined');
  // the type carries a quantity stepper: ×1.25 grows the type row and the plan
  await React.act(async()=>document.querySelector('button[aria-label="Increase Beer & cider quantity"]').click());
  assert(document.body.textContent.includes('×1.25'), 'multiplier shown on the card');
  assert(document.body.textContent.includes('≈ 224'), 'type row grows: 179 usual → 224 at ×1.25 (one beer = one 330ml bottle)');
  await React.act(async()=>button('Continue').click());
  assert(document.body.textContent.includes('Let our team decide'));
  // the categories step is SCOPED to the chosen type: beer + cider only, with
  // beer preselected by the type default and real per-card quantities
  assert(document.body.textContent.includes('inside your chosen types'));
  const categoryCards = [...document.querySelectorAll('button[aria-pressed]')].filter(candidate => candidate.textContent.includes('≈ ') || candidate.textContent.includes('Ask our team'));
  assert.equal(categoryCards.length, 2, 'scoped to the chosen type');
  assert(categoryCards[0].textContent.includes('Beer & lager'), 'top category first');
  assert(categoryCards[0].textContent.includes('Popular'));
  assert.equal(categoryCards[0].getAttribute('aria-pressed'), 'true', 'type default preselected');
  // the selected card shows its assigned share — scaled by the type adjustment
  assert(categoryCards[0].textContent.includes('≈ 224 assumed units'), 'per-card recommendation at ×1.25');
  const ciderCard = categoryCards.find(candidate => candidate.textContent.includes('Cider'));
  assert(ciderCard && ciderCard.textContent.includes('≈ 159 assumed units'), 'unselected card shows its standalone quantity (scaled)');
  // toggling a category populates the estimate with its assigned share
  const savedPlan=()=>JSON.parse(window.sessionStorage.getItem('drinksharbour-occasion-wizard'));
  assert.deepEqual(savedPlan().items.map(x=>x.name),['Beer & lager','Water']);
  await React.act(async()=>ciderCard.click());
  assert(savedPlan().items.some(x=>x.name==='Cider'),'new category enters the request without copying');
  assert.equal(savedPlan().items.reduce((s,x)=>s+Number(x.quantity),0),Object.values(savedPlan().suggested).reduce((s,x)=>s+x,0));
  await React.act(async()=>ciderCard.click());
  assert(!savedPlan().items.some(x=>x.name==='Cider'),'removed category leaves request');
  await React.act(async()=>button('Continue').click());
  // build step: only the selected drink is planned — beer alone, scaled ×1.25
  assert(document.body.textContent.includes('Your automatic list updates as you plan.'));
  assert(!document.body.textContent.includes('Cider')); // unselected drinks are not planned
  assert(document.body.textContent.includes('≈ 224'));
  // back to the guests step: three hops (build → categories → types → guests)
  await React.act(async()=>button('Back').click());
  await React.act(async()=>button('Back').click());
  await React.act(async()=>button('Back').click());
  setValue(document.getElementById('wizard-alcohol'),'100');
  setValue(document.getElementById('wizard-hours'),'6');
  setValue(document.getElementById('wizard-men'),'80');
  await React.act(async()=>document.querySelector('button[aria-label="Increase adults"]').click());
  assert.equal(document.getElementById('wizard-children').value,'9');
  assert(document.body.textContent.includes('60 people'));
  await React.act(async()=>button('Continue').click());
  // the types step keeps its selection on the way back through
  assert.equal(beerType.getAttribute('aria-pressed'), 'true', 'type selection survives navigation');
  // reset the type adjustment: the stepper returns to the usual plan
  await React.act(async()=>document.querySelector('button[aria-label="Decrease Beer & cider quantity"]').click());
  assert(document.body.textContent.includes('≈ 393'), 'adjustment reset restores the usual plan at the new inputs');
  assert(!document.body.textContent.includes('≈ 529'), 'the ×1.25 inflation is gone');
  await React.act(async()=>button('Continue').click());
  await React.act(async()=>button('Continue').click());
  // the plan recalculated live: (51×60%×1.3)/100 = 40 served × rate 1.25 = 50 → 72 case-rounded
  assert(document.body.textContent.includes('≈ 393'));
  assert(!document.body.textContent.includes('≈ 48'));
  await React.act(async()=>button('Continue').click());
  await React.act(async()=>button('Review my plan').click());
  // review ends in an explicit choice: cart, or the agent (request form)
  assert(document.body.textContent.includes('Add to cart and pay now'));
  assert(!document.body.textContent.includes('Send request to our team'), 'the request form waits for the agent choice');
  await React.act(async()=>[...document.querySelectorAll('button[role="radio"]')].find(candidate=>candidate.textContent.includes('Send the list to an agent')).click());
  assert(document.body.textContent.includes('comes back to you with the total price'));
  // review reuses the request form (loader mocks an authenticated customer)
  assert(document.body.textContent.includes('Send request to our team'));
  assert(document.getElementById('occasion-city').value,'plan city pre-filled');
  assert(document.body.textContent.includes('Budget range: ₦1,000,000 – ₦2,000,000'));
  assert(document.body.textContent.includes('60 (51 adults, 9 children)'));
  assert(document.body.textContent.includes('Beer & lager')); // the single selected category
  assert(document.body.textContent.includes('≈ 393')); // after the adult trade; gender never changes quantities
  assert(document.body.textContent.includes('Adult gender mix: 80% men / 20% women'));
  assert(document.body.textContent.includes('about 100% of adults likely to drink alcohol'));
  // the planning detail has a live guests input that resizes the plan and the form
  setValue(document.getElementById('wizard-review-guests'), '80');
  await React.act(async()=>{}); // flush re-seed + draft rewrite + form restore
  assert(document.body.textContent.includes('71 adults, 9 children'));
  assert(document.body.textContent.includes('≈ 547')); // 71 drinkers × 7 servings (6h curve) × 1.1 → 547 beer bottles
  assert.equal(document.getElementById('occasion-guests').value, '80', 'form guests follows the planning detail');
  assert.equal(requests,0);
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}
});

test('all eight topic pages offer the correct parent brief, buying steps and unique metadata', async () => {
  const route = load('app/occasions/[occasion]/[subpage]/page.tsx');
  const params = route.generateStaticParams();
  assert.equal(params.length, 8);
  const descriptions = new Set();
  for (const entry of params) {
    const props = { params: Promise.resolve(entry) };
    const html = renderToStaticMarkup(await route.default(props));
    const dom = new JSDOM(html);
    try {
      const doc = dom.window.document;
      assert.equal(doc.querySelectorAll('h1').length, 1);
      assert(doc.querySelector(`a[href="/occasions/${entry.occasion}#occasion-planner"]`), JSON.stringify(entry));
      assert(doc.querySelector('[aria-label="How to arrange your drinks order"]'), JSON.stringify(entry));
      assert(doc.querySelector('a[href="/authenticity-guarantee"]'));
      const meta = await route.generateMetadata(props);
      assert.equal(new URL(meta.alternates.canonical).pathname, `/occasions/${entry.occasion}/${entry.subpage}`);
      assert(meta.description.length <= 160, `${entry.subpage}: ${meta.description.length}`);
      descriptions.add(meta.description);
      const image = { weddings: 'wedding-drinks-abuja', gifting: 'drinks-gifting-abuja', 'house-parties': 'party-drinks-abuja', corporate: 'og-default' }[entry.occasion];
      assert(meta.openGraph.images[0].url.includes(image), entry.subpage);
      assert.equal(meta.openGraph.description, meta.description);
      assert.equal(meta.twitter.description, meta.description);
      const schemas = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(el => JSON.parse(el.textContent));
      assert.equal(schemas.find(schema => schema['@type'] === 'BreadcrumbList').itemListElement.length, 4);
    } finally { dom.window.close(); }
  }
  assert.equal(descriptions.size, 8);
});

test('gifting asks for delivery and recipient requirements without treating recipients as guests', () => {
  const Form = load('components/Occasions/OccasionRequestForm.tsx').default;
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(Form, { occasion: 'gifting', fixedOccasion: true, preferences: [], items: [] })));
  try {
    const doc = dom.window.document;
    assert.match(doc.getElementById('occasion-planner-heading').textContent, /gift brief/);
    assert.match(doc.querySelector('label[for="occasion-date"]').textContent, /Requested delivery date/);
    assert.equal(doc.getElementById('occasion-guests'), null);
    assert.match(doc.getElementById('occasion-notes').getAttribute('placeholder'), /recipient/);
  } finally { dom.window.close(); }
});

test('only accepted occasion requests emit a consent-aware lead without personal details', async () => {
  const events = [];
  let accepted = false;
  const api = load('lib/occasionRequest.ts', {
    '@/lib/fetchWithAuth': { fetchWithAuth: async () => ({ ok: accepted, json: async () => accepted
      ? { success: true, data: { reference: 'private-reference', dueAt: '2026-12-01', conversationId: 'private-thread' } }
      : { success: false, message: 'Unavailable' } }) },
    '@/lib/gtag': { gtagEvent: (...args) => events.push(args) },
  });
  const input = { occasion: 'gifting', email: 'private@example.test', notes: 'Private requirements', budget: '100000' };
  await assert.rejects(api.submitOccasionRequest(input), /Unavailable/);
  assert.deepEqual(events, []);
  accepted = true;
  await api.submitOccasionRequest(input);
  assert.deepEqual(events, [['generate_lead', { lead_type: 'occasion', occasion_type: 'gifting' }]]);
  const tracking = load('lib/commercialEnquiry.ts', { '@/lib/gtag': { gtagEvent: () => { throw Error('Tag unavailable'); } } });
  assert.doesNotThrow(() => tracking.trackOccasionLead('gifting'));
});

test('category steppers adjust quantities and the total estimate follows', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, fetch:global.fetch, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  const { planningInputKey } = load('lib/wizardLivePlan.ts');
  const initial={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'10',hours:'4',types:['beer'],categories:['beer'],items:[]};
  let current=initial;
  let patch;
  // mirror the wizard shell: patches carrying `suggested` stamp the signature
  const onPatch=value=>{patch=value.suggested?{...value,suggestionInputsKey:planningInputKey(current)}:value;current={...current,...patch};};
  try {
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/CategoriesStep.tsx').default,{state:initial,errors:{},onPatch})));
    // the card quantity and the units-only total estimate
    assert(document.body.textContent.includes('≈ 165 assumed units'), 'quantity preview intact');
    assert(document.body.textContent.includes('≈ 297'), 'total units (beer 165 + water 132)');
    assert(!document.body.textContent.includes('Catalogue ≈'), 'no client pricing on the categories step');
    // stepping beer up one bottle patches the SAME override source the build step uses
    await React.act(async()=>document.querySelector('button[aria-label="Increase Beer & lager quantity"]').click());
    assert.equal(patch.suggested.beer, 166);
    assert.ok(patch.suggestionInputsKey, 'override tied to the planning-input signature');
    // re-render with the patched state: card and total follow
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/CategoriesStep.tsx').default,{state:current,errors:{},onPatch})));
    assert(document.body.textContent.includes('≈ 166 assumed units (adjusted)'), 'adjusted card quantity');
    assert(document.body.textContent.includes('≈ 298'), 'total follows the stepper');
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
  }
});

test('categories the shop has no product in are hidden and dropped from the plan', async () => {
  const { stockedFromResponse, emptyCategoryIds } = load('components/Occasions/wizard/useCategoryAvailability.ts');
  assert.equal(stockedFromResponse({ data: { products: [{}] } }), true);
  assert.equal(stockedFromResponse({ data: { products: [] } }), false);
  assert.equal(stockedFromResponse({ message: 'error' }), null, 'an unclear answer hides nothing');
  assert.deepEqual([...emptyCategoryIds(['beer', 'cider', 'water'], { beer: true, cider: false })], ['cider'], 'unknown stays visible');
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, fetch:global.fetch, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  const origin = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://availability.test';
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  // cider is empty, malt-drinks fails (stays shown), everything else stocked
  global.fetch = async url => {
    const category = new URL(String(url)).searchParams.get('category');
    if (category === 'malt-drinks') return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ data: { products: category === 'cider' ? [] : [{ name: 'x' }] } }) };
  };
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  let current={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'0',hours:'4',types:['beer','non-alcoholic'],categories:['beer','cider','water'],items:[]};
  const patches=[];
  const onPatch=value=>{patches.push(value);current={...current,...value};};
  try {
    const Step = load('components/Occasions/wizard/steps/CategoriesStep.tsx').default;
    await React.act(async()=>root.render(React.createElement(Step,{state:current,errors:{},onPatch})));
    await React.act(async()=>{ await new Promise(resolve => setTimeout(resolve, 20)); });
    const labels = [...document.querySelectorAll('button[aria-pressed] .truncate')].map(node => node.textContent);
    assert(labels.includes('Beer & lager'));
    assert(!labels.includes('Cider'), 'empty category hidden');
    assert(labels.includes('Malt drinks'), 'a failed check keeps the card');
    assert.deepEqual(patches.at(-1).categories, ['beer', 'water'], 'a selected empty category leaves the plan');
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
    if (origin === undefined) delete process.env.NEXT_PUBLIC_API_URL; else process.env.NEXT_PUBLIC_API_URL = origin;
  }
});

test('extras step: cards explain each add-on, suggestions come from the plan and add in one tap', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'200',children:'0',categories:['beer','red-wine'],step:'extras'};
  let patch;
  try {
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/ExtrasStep.tsx').default,{state,errors:{},onPatch:value=>{patch=value;}})));
    const cards=[...document.querySelectorAll('button[aria-pressed]')];
    assert.equal(cards.length,9,'one card per add-on');
    assert(document.body.textContent.includes('≈ ₦1,000,000 · ₦5,000 × 200 guests'),'cocktails priced per guest');
    assert(document.body.textContent.includes('≈ ₦200,000 · 10 servers × ₦20,000'),'servers priced from guests');
    assert.match(cards[0].textContent,/^Ice.*Suggested/,'suggested add-ons lead');
    assert(/kg \(\d+ bags?\)/.test(document.body.textContent),'ice amount from the plan');
    assert(document.body.textContent.includes('4 add-ons suit your plan'));
    await React.act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Add suggested').click());
    assert.deepEqual(Object.entries(patch.extras).filter(([,on])=>on).map(([key])=>key).sort(),['cooling','glassware','ice','staff']);
    // servers stepper: chosen number patches `servers`
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/ExtrasStep.tsx').default,{state:{...state,extras:{...state.extras,staff:true}},errors:{},onPatch:value=>{patch=value;}})));
    await React.act(async()=>document.querySelector('button[aria-label="Fewer servers"]').click());
    assert.equal(patch.servers,9,'one fewer than the 10 recommended');
    assert(document.body.textContent.includes('0/500'),'notes counter');
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
  }
});

test('extras step: glassware picks come from the shop on the same page', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, fetch:global.fetch, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  const origin = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://extras.test';
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const urls=[];
  global.fetch = async url => { urls.push(String(url)); return { ok: true, json: async () => ({ data: { products: [{ _id: 'p1', slug: 'flutes', name: 'Crystal Flutes', availableAt: [{ _id: 'l1', tenant: { _id: 't', name: 'S', slug: 's' }, sizes: [{ _id: 's1', size: 'Set of 6', stock: 5, pricing: { websitePrice: 18000, currency: 'NGN' } }] }] }] } }) }; };
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'100',children:'0',categories:['red-wine'],step:'extras',extras:{...load('lib/wizardState.ts').EMPTY_EXTRAS,glassware:true}};
  let patch;
  try {
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/ExtrasStep.tsx',{'next/image':{__esModule:true,default:()=>null}}).default,{state,errors:{},onPatch:value=>{patch=value;}})));
    await React.act(async()=>{ await new Promise(resolve=>setTimeout(resolve,20)); });
    assert(urls.some(u=>new URL(u).searchParams.get('category')==='glassware'),'searched the glassware category');
    assert(document.body.textContent.includes('Crystal Flutes'));
    await React.act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Add').click());
    assert.deepEqual(patch.extraProducts.glassware.map(p=>[p.name,p.quantity,p.price]),[['Crystal Flutes',1,18000]]);
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
    if (origin === undefined) delete process.env.NEXT_PUBLIC_API_URL; else process.env.NEXT_PUBLIC_API_URL = origin;
  }
});

test('price tiers steer the build step catalogue sample per type', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, fetch:global.fetch, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  const origin = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://catalogue.test';
  const urls = [];
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  global.fetch = async url => { urls.push(String(url)); return {ok:true,json:async()=>({data:{products:[]}})}; };
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  try {
    const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'0',hours:'4',types:['beer','spirits'],categories:['beer','gin','whisky','brandy'],priceTiers:{spirits:'premium'},planMode:'myself',items:[]};
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/BuildListStep.tsx').default,{state,errors:{},onPatch:()=>{}})));
    const sortFor = key => {
      const call = urls.map(u => new URL(u)).find(u => u.searchParams.get('category') === key);
      return call ? call.searchParams.get('sort') : null;
    };
    // spirits tier = premium → top-shelf sample; beer default = standard → relevance
    assert.equal(sortFor('gin'), 'price_high');
    assert.equal(sortFor('whisky'), 'price_high');
    assert.equal(sortFor('brandy'), 'price_high');
    assert.equal(sortFor('beer'), null, 'standard tier keeps relevance order');
    // switching the beer tier to cheap sorts it cheapest-first
    urls.length = 0;
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/BuildListStep.tsx').default,{state:{...state,priceTiers:{spirits:'premium',beer:'cheap'}},errors:{},onPatch:()=>{}})));
    assert.equal(sortFor('beer'), 'price_low');
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
    if(origin===undefined) delete process.env.NEXT_PUBLIC_API_URL; else process.env.NEXT_PUBLIC_API_URL=origin;
  }
});


 const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'100',children:'0',categories:['whisky','champagne','sparkling-wine']};
test('brand search finds any bottle and adds it to the quote', async () => {
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/occasions'});
  const prior = {window:global.window, document:global.document, fetch:global.fetch, IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
  const origin = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://catalogue.test';
  Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  global.fetch = async url => {
    const params = new URL(url).searchParams;
    const water = params.get('category') === 'water';
    const searched = Boolean(params.get('q'));
    const name = searched ? 'Smirnoff Red 75cl' : water ? 'Spring water' : 'House Lager';
    const price = searched ? 6000 : water ? 200 : 800;
    const volume = searched ? 750 : water ? 500 : 650;
    return {ok:true,json:async()=>({data:{products:[{
      id:searched?'smirnoff':water?'water':'beer', slug:'x', name,
      abv:water?0:5, isAlcoholic:!water,
      availableAt:[{_id:'listing'+(searched?'2':''),tenant:{_id:'tenant',name:'Seller',slug:'seller'},sizes:[{
        _id:'size'+(searched?'2':''),size:volume>=1000?'1L':volume+'ml',stock:500,pricing:{websitePrice:price,currency:'NGN'}
      }]}]
    }]}})};
  };
  const {createRoot}=require('react-dom/client'); const root=createRoot(document.getElementById('root'));
  const lib=load('lib/wizardLivePlan.ts');
  const initial={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'10',hours:'4',types:['beer'],categories:['beer'],planMode:'myself',items:[]};
  let current=initial;
  let patch;
  const onPatch=value=>{current={...current,...value, ...(value.productQuantities?{productInputsKey:lib.planningInputKey(current)}:{})};patch=value;};
  try {
    await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/BuildListStep.tsx').default,{state:initial,errors:{},onPatch})));
    // type a brand the sample does not carry
    const input = [...document.querySelectorAll('input[type="search"]')][0];
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, 'smirnoff');
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    await React.act(async()=>{ await new Promise(resolve => setTimeout(resolve, 600)); });
    assert(document.body.textContent.includes('Smirnoff Red 75cl'), 'search result renders');
    // add it to the quote
    const addRow = [...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent.includes('Smirnoff Red 75cl'));
    await React.act(async()=>addRow.click());
    assert.ok(patch.productPicks, 'pick identity captured');
    const pickedId = Object.keys(patch.productPicks).find(id => patch.productPicks[id].name === 'Smirnoff Red 75cl');
    assert.ok(pickedId, 'the searched bottle is captured');
    assert.ok(patch.productQuantities[pickedId] > 0, 'the searched bottle joins the allocation');
    assert(!JSON.stringify(patch).includes('price'), 'no client prices enter the patch');
    // the searched bottle travels to the request with its own name/size/quantity
    const live=lib.liveWizardState(current);
    const row=live.items.find(x=>x.name==='Smirnoff Red 75cl');
    assert.ok(row, 'searched bottle becomes a request row');
    assert.equal(row.size,'750ml');
  } finally {
    await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);
    if(origin===undefined) delete process.env.NEXT_PUBLIC_API_URL; else process.env.NEXT_PUBLIC_API_URL=origin;
  }
});

// 2 Dec 2026 (user request) supersedes "never show the guest plan next to a
// manual list": the sidebar now shows each planned category with what is LEFT.
test('manual sidebar shows what is left of the guest plan and lists the rest of the list',()=>{
 const state={...load('lib/wizardState.ts').initialWizardState,buildMode:'own',guests:'300',items:[{id:'funded-water',name:'Spring water',quantity:'4',size:'500ml',unit:'bottles'}]};
 const html=renderToStaticMarkup(React.createElement(load('components/Occasions/wizard/EstimateSidebar.tsx').default,{state,items:state.items,lines:[{key:'beer',label:'Beer & lager',bottles:1210,alcoholic:true,step:1,math:''}],sheetOpen:false,onSheetToggle:()=>{},onAutomatic:()=>{}}));
 assert(html.includes('Spring water'),'a line with no planner category is listed apart');
 assert(html.includes('Beer &amp; lager'),'planned category shown');
 assert(html.includes('1,210 left'),'nothing on the list yet → the whole plan is left');
 assert(!html.includes('Category reference estimate'));
 assert(html.includes('Use automatic guest quantities'));
});

test('automatic sidebar shows the running catalogue estimate per guest; manual list shows none',()=>{
 const base={...load('lib/wizardState.ts').initialWizardState,guests:'100',children:'0'};
 const lines=[{key:'beer',label:'Beer & lager',bottles:120,alcoholic:true,step:1,math:''}];
 const estimate={cost:450000,savings:0,unpriced:['gin']};
 const Sidebar=load('components/Occasions/wizard/EstimateSidebar.tsx').default;
 const html=renderToStaticMarkup(React.createElement(Sidebar,{state:{...base,buildMode:'suggestions'},items:[],lines,estimate,sheetOpen:false,onSheetToggle:()=>{}}));
 assert(html.includes('₦450,000'),'total');
 assert(html.includes('₦4,500 per guest'),'per guest');
 assert(html.includes('1 drink not priced yet'),'unpriced drinks are counted, not guessed');
 const manual=renderToStaticMarkup(React.createElement(Sidebar,{state:{...base,buildMode:'own'},items:[],lines,estimate:undefined,sheetOpen:false,onSheetToggle:()=>{}}));
 assert(!manual.includes('Estimated cost'));
});

test('restored generated bottle lists resume as one live automatic guest plan',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/occasions'});
 const prior={window:global.window,document:global.document,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const initial=load('lib/wizardState.ts').initialWizardState;
 window.sessionStorage.setItem('drinksharbour-occasion-wizard',JSON.stringify({...initial,occasion:'corporate',city:'Abuja',guests:'300',children:'0',hours:'4',alcoholPct:65,step:'categories',categories:['beer','red-wine','juice'],buildMode:'own',items:[{id:'funded-water',name:'Water',size:'500ml',unit:'bottles',quantity:'4'}]}));
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 try {
  await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/OccasionWizard.tsx').default)));
  const saved=JSON.parse(window.sessionStorage.getItem('drinksharbour-occasion-wizard'));
  assert.equal(saved.buildMode,'suggestions');
  assert(saved.items.some(x=>x.name==='Red wine'));
  assert(saved.items.some(x=>x.name==='Juice'));
  assert(saved.items.every(x=>x.fromSuggestions));
  assert.equal(saved.items.reduce((s,x)=>s+Number(x.quantity),0),Object.values(saved.suggested).reduce((s,x)=>s+x,0));
  assert(document.body.textContent.includes('Automatic guest plan'));
  assert(!document.body.textContent.includes('Category reference estimate'));
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}
});

// Occasion CX pass (Dec 2026): the cart branch of the review finish must never
// dead-end — if the shop cannot take a single line, the agent form is offered
// right there instead of "send these after adding the rest".
const finishMocks={'next/navigation':{useRouter:()=>({push:()=>{}})},'@/context/CartContext':{useCart:()=>({cartState:{cartArray:[]},addToCart:()=>({success:true}),updateQuantity:()=>{}})}};

test('review finish: a list nothing can take still offers the agent form',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/occasions'});
 const prior={window:global.window,document:global.document,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'0',city:'Abuja',items:[{id:'b1',name:'Ghost Bottle',quantity:'2',size:'75cl',unit:'bottles'}]};
 // A picked row whose id carries no seller:size listing is blocked outright.
 const rows=[{id:'b1',name:'Ghost Bottle',size:'75cl',quantity:2,unit:'bottles',status:'picked',href:'/product/ghost'}];
 try{
  await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/FinishChoice.tsx',finishMocks).default,{state,rows,onReceipt:()=>{},headingRef:{current:null}})));
  await React.act(async()=>[...document.querySelectorAll('button[role="radio"]')].find(b=>b.textContent.includes('Add to cart and pay now')).click());
  assert(document.body.textContent.includes('Nothing on this list is in stock yet'),'the disabled add button explains itself');
  assert(document.body.textContent.includes('Send this list to our team instead'),'the agent route is offered, not dead-ended');
  assert(document.body.textContent.includes('Send request to our team'),'the request form is mounted with the whole list');
  assert(document.body.textContent.includes('Ghost Bottle'),'the blocked row travels to the team');
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}
});

test('review finish: one failed stock check settles as a blocked row, never an endless check',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/occasions'});
 const prior={window:global.window,document:global.document,fetch:global.fetch,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 // The product-page lookup itself throws (the old pool had no catch: the plan
 // stayed on "Checking…" forever with an unhandled rejection).
 const throwing={...finishMocks,'./usePastedListMatches':{catalogueSearchUrl:(origin,key,opts)=>`${origin}/x`,fetchProductPage:async()=>{throw Error('product page unavailable');}}};
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 const state={...load('lib/wizardState.ts').initialWizardState,occasion:'weddings',guests:'60',children:'0',city:'Abuja',items:[{id:'b1',name:'Shop Bottle',quantity:'2',size:'75cl',unit:'bottles'}]};
 const rows=[{id:'b1',name:'Shop Bottle',size:'75cl',quantity:2,unit:'bottles',status:'listed',href:'/product/shop-bottle'}];
 try{
  await React.act(async()=>root.render(React.createElement(load('components/Occasions/wizard/steps/FinishChoice.tsx',throwing).default,{state,rows,onReceipt:()=>{},headingRef:{current:null}})));
  await React.act(async()=>[...document.querySelectorAll('button[role="radio"]')].find(b=>b.textContent.includes('Add to cart and pay now')).click());
  await React.act(async()=>{await new Promise(r=>setTimeout(r,30));});
  assert(document.body.textContent.includes('Could not check this product'),'the row settles as blocked for our team');
  assert(!document.body.textContent.includes('Checking each product'),'the spinner does not hang');
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}
});

test('sign-in returns to the page the planner is on (an /events plan survives the sign-in round trip)',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/events'});
 const prior={window:global.window,document:global.document,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 try{
  await React.act(async()=>root.render(React.createElement(load('components/Occasions/OccasionRequestForm.tsx',{'@/context/AuthContext':{useAuth:()=>({isAuthenticated:false,isLoading:false,user:undefined})}}).default,{occasion:'',preferences:[],items:[]})));
  const link=[...document.querySelectorAll('a')].find(a=>a.getAttribute('href')?.includes('/login?redirect='));
  assert(link,'the sign-in link is present');
  assert(link.getAttribute('href').includes(encodeURIComponent('/events')),'the return path is the current page, not /occasions');
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}
});

test('the mobile breakdown sheet is a non-modal dialog that names its close button',()=>{
 const Sidebar=load('components/Occasions/wizard/EstimateSidebar.tsx').default;
 const props={items:[],lines:[{key:'beer',label:'Beer & lager',bottles:120,alcoholic:true,step:1,math:''}],sheetOpen:true,onSheetToggle:()=>{},onAutomatic:()=>{}};
 const open=renderToStaticMarkup(React.createElement(Sidebar,{state:{...load('lib/wizardState.ts').initialWizardState,buildMode:'suggestions',guests:'60',children:'0'},estimate:{cost:450000,savings:0,unpriced:[]},...props}));
 assert(open.includes('aria-label="Quantity breakdown"'),'the sheet is labelled');
 assert(!open.includes('aria-modal'),'a panel with a live page behind it is not modal');
 assert(open.includes('aria-label="Close breakdown"'),'the close button is named');
});
