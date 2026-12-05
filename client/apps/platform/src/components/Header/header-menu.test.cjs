const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const ts=require('typescript'),React=require('react');
const {JSDOM}=Module.createRequire(path.resolve(__dirname,'../../../../admin/package.json'))('jsdom');
test('secondary navigation remains reachable in Browse and closes on Escape and navigation',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const previous={window:global.window,document:global.document};Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');
 document.addEventListener('click',event=>event.preventDefault());
 const file=path.join(__dirname,'HeaderNav.tsx'),m=new Module(file,module);m.paths=module.paths;
 m.require=name=>name==='next/link'?{__esModule:true,default:({children,...props})=>React.createElement('a',props,children)}:require(name);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
 const root=createRoot(document.getElementById('root'));
 const occasionLinks = [
  {name:'Send a gift',href:'/occasions/gifting'},
  {name:'Weddings',href:'/occasions/weddings'},
  {name:'Parties',href:'/occasions/house-parties'},
 ];
 const header = fs.readFileSync(path.join(__dirname,'Header.tsx'),'utf8');
 for (const {href} of occasionLinks) {
  const declaration = header.split('\n').find(line => line.includes(`href: "${href}"`));
  assert.ok(declaration && !declaration.includes('primary: true'), `${href} should be a Browse link in the storefront`);
 }
 const links=[{name:'Shop',href:'/shop'},...occasionLinks,{name:'Brands',href:'/brands'},{name:'Sale',href:'/deals',sale:true}];
 try{
  await React.act(async()=>root.render(React.createElement(m.exports.HeaderNav,{navLinks:links,variant:'default',getTextColor:()=>'',pathname:'/brands'})));
  const details=document.querySelector('details');assert.ok(details,'secondary links should use a compact disclosure');
  assert.ok(details.querySelector('a[href="/brands"]'));
  for (const {href} of occasionLinks) {
   assert.ok(details.querySelector(`a[href="${href}"]`), `${href} should appear in Browse`);
  }
  assert.ok(!details.contains(document.querySelector('a[href="/shop"]')));
  assert.ok(!details.contains(document.querySelector('a[href="/deals"]')));
  details.open=true;await React.act(async()=>document.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  assert.equal(details.open,false);
  assert.equal(document.activeElement,details.querySelector('summary'));
  details.open=true;await React.act(async()=>document.dispatchEvent(new dom.window.Event('pointerdown',{bubbles:true})));
  assert.equal(details.open,false,'clicking outside closes Browse');
  details.open=true;await React.act(async()=>details.querySelector('a').dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true})));
  assert.equal(details.open,false);
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,previous);}
});
test('primary navigation leads with the buying journey; occasion and business destinations stay secondary',async()=>{
 const header=path.join(__dirname,'Header.tsx'),source=fs.readFileSync(header,'utf8');
 const lines=source.split('\n');
 const indexOf=(href)=>lines.findIndex(line=>line.includes(`href: "${href}"`));
 // Journey order: shop → browse categories → deals → delivery → track order.
 const primary=['/shop','/categories','/deals','/shipping-info','/order-tracking'];
 const positions=primary.map(indexOf);
 for (const [i,href] of primary.entries()) {
  assert.ok(positions[i]>=0,`${href} should be a header link`);
  if(i>0)assert.ok(positions[i]>positions[i-1],`${href} should follow ${primary[i-1]} in the nav list`);
  const line=lines[positions[i]];
  // /shop is primary by rule in HeaderNav.isPrimaryNavLink — no flag needed.
  assert.ok(line.includes('primary: true')||line.includes('sale: true')||href==='/shop',`${href} should be a primary nav item`);
 }
 // Secondary destinations never re-enter the primary bar.
 for (const href of ['/occasions','/occasions/gifting','/occasions/weddings','/occasions/house-parties','/business','/brands','/vendors']) {
  const line=lines[indexOf(href)];
  assert.ok(line,`${href} should remain a header link`);
  assert.ok(!line.includes('primary: true'),`${href} should stay secondary (More dropdown)`);
 }
 // Rendered: journey links outside the disclosure, secondary inside it.
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 const previous={window:global.window,document:global.document};Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');
 document.addEventListener('click',event=>event.preventDefault());
 const file=path.join(__dirname,'HeaderNav.tsx'),m=new Module(file,module);m.paths=module.paths;
 m.require=name=>name==='next/link'?{__esModule:true,default:({children,...props})=>React.createElement('a',props,children)}:require(name);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
 const root=createRoot(document.getElementById('root'));
 const links=[
  {name:'Shop',href:'/shop'},{name:'Categories',href:'/categories',primary:true},{name:'Deals',href:'/deals',sale:true},
  {name:'Delivery',href:'/shipping-info',primary:true},{name:'Track Order',href:'/order-tracking',primary:true},
  {name:'Occasions',href:'/occasions'},{name:'For Business',href:'/business'},{name:'Brands',href:'/brands'},
 ];
 try{
  await React.act(async()=>root.render(React.createElement(m.exports.HeaderNav,{navLinks:links,variant:'default',getTextColor:()=>'',pathname:'/shop'})));
  const details=document.querySelector('details');
  for (const href of ['/shop','/categories','/deals','/shipping-info','/order-tracking']) {
   const anchor=document.querySelector(`a[href="${href}"]`);
   assert.ok(anchor,`${href} should render in the primary bar`);
   assert.ok(!details.contains(anchor),`${href} should sit outside the More dropdown`);
  }
  for (const href of ['/occasions','/business','/brands']) {
   assert.ok(details.querySelector(`a[href="${href}"]`),`${href} should appear in the More dropdown`);
  }
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,previous);}
});
