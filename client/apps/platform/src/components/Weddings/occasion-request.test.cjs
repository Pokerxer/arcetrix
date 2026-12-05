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
      if (request === 'next/navigation') return { notFound() { throw new Error('NOT_FOUND'); } };
      if (request === '@/app/fonts') return { fraunces: { className: 'test-display-font' } };
      if (request.startsWith('@/') || request.startsWith('.')) {
        const base = request.startsWith('@/') ? path.join(sourceRoot, request.slice(2)) : path.resolve(path.dirname(filename), request);
        return read([base, base + '.ts', base + '.tsx'].find(file => fs.existsSync(file) && fs.statSync(file).isFile()) || base);
      }
      return require(request);
    };
    m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
    return m.exports;
  }
  return read(path.join(sourceRoot, relative));
}

async function mount(occasion = 'weddings'){
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/occasions/weddings'});
 const prior={window:global.window,document:global.document,fetch:global.fetch,IS_REACT_ACT_ENVIRONMENT:global.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');const root=createRoot(document.getElementById('root'));
 if (occasion === 'gifting') dom.window.localStorage.setItem('drinksharbour-occasion-draft:gifting', JSON.stringify({ fields: { guests: '300' } }));
 const Planner=load('components/Occasions/OccasionRequestForm.tsx').default;
 await React.act(async()=>root.render(React.createElement(Planner, occasion === 'gifting' ? { occasion, fixedOccasion: true, preferences: [], items: [] } : {})));
 async function change(id,value){await React.act(async()=>{const el=document.getElementById(id),proto=el.tagName==='TEXTAREA'?dom.window.HTMLTextAreaElement.prototype:el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});}
 return {dom,root,change,submit:()=>React.act(async()=>document.querySelector('#occasion-planner form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))),close:async()=>{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,prior);}};
}
test('a gift enquiry keeps recipient requirements and excludes a restored event guest count', async () => {
 const h = await mount('gifting'); let submitted;
 global.fetch = async (url, options) => { submitted = JSON.parse(options.body.get('payload')); return { ok: true, json: async () => ({ success: true, data: { reference: 'DH-GIFT', dueAt: '2026-12-01', conversationId: 'gift-thread', channel: 'email' } }) }; };
 try {
  await h.change('occasion-city', 'Abuja'); await h.change('occasion-name', 'Ada'); await h.change('occasion-email', 'ada@example.test');
  await h.change('occasion-notes', 'Five staff gifts, alcohol-free, please check packaging.');
  await React.act(async () => document.getElementById('occasion-consent').click()); await h.submit();
  assert.equal(submitted.occasion, 'gifting');
  assert.equal(submitted.guests, '');
  assert.match(submitted.notes, /Five staff gifts/);
  assert(document.body.textContent.includes('DH-GIFT'));
 } finally { await h.close(); }
});
