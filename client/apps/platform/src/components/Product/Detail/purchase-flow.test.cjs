const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const ts=require('typescript'),React=require('react');
const {JSDOM}=Module.createRequire(path.resolve(__dirname,'../../../../../admin/package.json'))('jsdom');

/** Component loader harness shared by both purchase-flow tests. `onAdd`
 *  receives the addToCart args (item 6 is the size, item 7 the subproduct id). */
function makeDetailLoader(onAdd){
 return function load(file){const m=new Module(file,module);m.paths=module.paths;m.require=name=>{
  if(name.endsWith('.css')||name.startsWith('swiper/css'))return {};
  if(name==='next/navigation')return {useRouter:()=>({push(){}})};
  if(name==='next/link')return {__esModule:true,default:({children,...props})=>React.createElement('a',props,children)};
  if(name==='swiper/react')return {Swiper:({children})=>React.createElement('div',null,children),SwiperSlide:({children})=>React.createElement('div',null,children)};
  if(name==='swiper/modules')return {};
  if(name==='commerce-core')return load(require.resolve(name));
  if(name==='@/context/CartContext')return {useCart:()=>({addToCart:async(...args)=>{onAdd(args);}})};
  if(name==='@/context/WishlistContext')return {useWishlist:()=>({wishlistState:{wishlistArray:[]}})};
  if(name==='@/context/CompareContext')return {useCompare:()=>({isInCompare:()=>false})};
  if(name.startsWith('@/context/Modal'))return {[`use${name.split('/').at(-1)}`]:()=>({})};
  if(name==='@/components/UI/OptimizedImage')return {__esModule:true,default:({src,alt})=>React.createElement('img',{src,alt})};
  if(name==='@/components/WhatsApp/whatsappLink')return load(path.resolve(__dirname,'../../WhatsApp/whatsappLink.ts'));
  if(name==='@/components/Merchandising/useOfferImpression')return {useOfferImpression:()=>({current:null})};
  if(name==='@/components/Merchandising/useMerchandising')return {useMerchandising:()=>({data:null}),cardAdvertisedPrice:()=>({price:null}),fireSponsoredClick:()=>{}};
  if(name==='@/components/Procurement/ProcurementActions')return {__esModule:true,AddToProcurement:Empty};
  if(name==='@/components/Merchandising/ProductOffers')return {SizeUpgrade:Empty,PremiumOffer:Empty,GiftOffer:Empty};
  if(name.startsWith('@/components/')&&!name.includes('ShoppingLocation')&&!name.endsWith('/Merchandising/offers'))return {__esModule:true,default:Empty};
  if(['./RelatedProducts','./ShareButton'].includes(name))return {__esModule:true,default:Empty};
  if(name.startsWith('@/')||name.startsWith('.')){
   const base=name.startsWith('@/')?path.resolve(__dirname,'../../..',name.slice(2)):path.resolve(path.dirname(file),name);
   return load([base,base+'.ts',base+'.tsx'].find(f=>fs.existsSync(f)));
  }
  return require(name);
 };m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);return m.exports;};
}
const Empty=()=>null;

/** Shared JSDOM + React root harness. */
function makeDom(url){
 const dom=new JSDOM('<div id="root"></div>',{url});
 const previous={window:global.window,document:global.document};Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=require('react-dom/client');
 const root=createRoot(dom.window.document.getElementById('root'));
 return {dom,previous,root,button:label=>[...dom.window.document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent.includes(label))};
}

test('detail cart quantity follows stock, size and seller changes while keeping explicit choices',async()=>{
 const {dom,previous,root,button}=makeDom('http://localhost/product/wine');
 let added;
 const load=makeDetailLoader(args=>{added=args;});
 const size=(id,stock,min=1)=>({_id:id,size:id,displayName:id,stock,minOrderQuantity:min,maxOrderQuantity:20,volumeMl:id==='large'?750:id==='small'?700:undefined,pricing:{websitePrice:1000,currencySymbol:'₦'}});
 let product={_id:'wine',name:'Wine',slug:'wine',volumeMl:1000,images:[],shoppingOffer:{subProductId:'a',sizeId:'large'},availableAt:[{_id:'a',tenant:{_id:'tenant-a',name:'Nearby seller'},sizes:[size('small',2),size('large',4)]},{_id:'b',tenant:{_id:'tenant-b',name:'Other seller'},sizes:[size('bottle',1),size('case',2,6)]}]};
 let blocked=false, preferredOffer;
 const render=()=>root.render(React.createElement(Detail,{key:product._id,productData:product,purchaseBlocked:blocked,marketplaceOffers:true,preferredOffer}));
 const Detail=load(path.join(__dirname,'index.tsx')).default;
 try{
  preferredOffer={seller:'b',size:'bottle'};
  await React.act(async()=>render());
  assert.equal(button('Other seller').getAttribute('aria-pressed'),'true','linked listing is selected over the default seller');
  assert.equal(button('bottle').getAttribute('aria-pressed'),'true','linked size is selected over the default size');
  await React.act(async()=>button('Add to cart').click());
  assert.equal(added[6],'bottle');assert.equal(added[7],'b');
  preferredOffer={seller:'b',size:'case'};
  await React.act(async()=>render());
  assert.match(document.body.textContent,/suggested seller or size is unavailable/);
  assert.equal(button('Nearby seller').getAttribute('aria-pressed'),'true');
  preferredOffer=undefined;
  await React.act(async()=>render());
  assert.match(document.body.textContent,/750ml/);assert.doesNotMatch(document.body.textContent,/1000ml/);
  assert.equal(button('large').getAttribute('aria-pressed'),'true','representative size is the default');
  for(let i=0;i<6;i++)await React.act(async()=>button('Increase quantity').click());
  assert.equal(document.querySelector('output').textContent,'4');assert.equal(button('Increase quantity').disabled,true);
  await React.act(async()=>button('Add to cart').click());assert.equal(added[5],4);assert.equal(added[6],'large');assert.equal(added[7],'a');
  await React.act(async()=>button('small').click());assert.equal(document.querySelector('output').textContent,'2');assert.match(document.body.textContent,/700ml/);assert.doesNotMatch(document.body.textContent,/750ml|1000ml/);
  await React.act(async()=>button('Specifications').click());assert.match(document.body.textContent,/Volume700ml/);assert.doesNotMatch(document.body.textContent,/1000ml/);
  await React.act(async()=>button('Other seller').click());assert.equal(document.querySelector('output').textContent,'1');assert.equal(button('case').disabled,true);
  product={...product,availableAt:[...product.availableAt].reverse()};await React.act(async()=>render());
  assert.equal(button('Other seller').getAttribute('aria-pressed'),'true');
  blocked=true;await React.act(async()=>render());assert.equal(button('Currently unavailable').disabled,true);

  const bottle=(id,label,stock,price)=>({
   ...size(id,stock),size:label,displayName:label,pricing:{websitePrice:price},
   image:{url:`/images/${id}.jpg`,alt:`Jameson ${label}`},imageScope:'variant',
  });
  const bottles=[bottle('large-bottle','450cl',3,172000),bottle('mini','20cl',40,8200),bottle('standard','70cl',12,26000)];
  product={_id:'jameson-original',name:'Jameson Original',slug:'jameson-original',images:[{url:'/images/catalog.jpg'}],
   availableAt:[{_id:'a',tenant:{_id:'tenant-a',name:'Nearby seller'},sizes:bottles}]};
  const primaryImage=()=>document.querySelector('.product-gallery img')?.getAttribute('src');
  blocked=false;
  await React.act(async()=>render());
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true');
  assert.match(button('Add to cart').textContent,/₦26,000/);
  assert.equal(primaryImage(),'/images/standard.jpg');

  product={...product,shoppingOffer:{subProductId:'a',sizeId:'standard'}};
  preferredOffer={seller:'',size:'mini'};
  await React.act(async()=>render());
  assert.equal(button('20cl').getAttribute('aria-pressed'),'true','size-only deep link survives the representative default after mount');
  assert.match(button('Add to cart').textContent,/₦8,200/);
  assert.equal(primaryImage(),'/images/mini.jpg');
  await React.act(async()=>button('Add to cart').click());
  assert.equal(added[6],'mini');assert.equal(added[7],'a');

  preferredOffer={seller:'',size:'deleted'};
  await React.act(async()=>render());
  assert.match(document.body.textContent,/suggested seller or size is unavailable/);
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true');
  assert.equal(primaryImage(),'/images/standard.jpg');

  preferredOffer={seller:'',size:'mini'};
  product={...product,availableAt:[{...product.availableAt[0],sizes:bottles.map(row=>row._id==='mini'?{...row,availableStock:0}:row)}]};
  await React.act(async()=>render());
  assert.match(document.body.textContent,/suggested seller or size is unavailable/);
  assert.equal(button('20cl').disabled,true);
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true');

  await React.act(async()=>button('70cl').click());
  product={...product,availableAt:[{...product.availableAt[0],sizes:product.availableAt[0].sizes.map(row=>row._id==='standard'?{...row,availableStock:0}:row)}]};
  await React.act(async()=>render());
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true','an explicit choice remains visible after it sells out');
  assert.equal(button('Currently unavailable').disabled,true);
  assert.equal(primaryImage(),'/images/standard.jpg');
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,previous);}
});

test('tenant storefront PDP preselects ?size= deep links without marketplace offers',async()=>{
 // Tenant subdomain: the surface flag is off, but search rows and cards on the
 // storefront deep-link "?size=" (audit item 5 leftover, 2026-12-05). The
 // size-selection code path is shared, so the preselection must work here too.
 const {dom,previous,root,button}=makeDom('http://harbour-wines.drinksharbour.com/product/jameson-original');
 let added;
 const load=makeDetailLoader(args=>{added=args;});
 const Detail=load(path.join(__dirname,'index.tsx')).default;
 const bottle=(id,label,stock,price)=>({_id:id,size:label,displayName:label,stock,minOrderQuantity:1,maxOrderQuantity:20,pricing:{websitePrice:price,currencySymbol:'₦'}});
 const bottles=[bottle('large-bottle','450cl',3,172000),bottle('mini','20cl',40,8200),bottle('standard','70cl',12,26000)];
 let product={_id:'jameson-original',name:'Jameson Original',slug:'jameson-original',images:[{url:'/images/catalog.jpg'}],
  shoppingOffer:{subProductId:'a',sizeId:'standard'},
  availableAt:[{_id:'a',tenant:{_id:'tenant-a',name:'Harbour Wines'},sizes:bottles}]};
 let preferredOffer;
 const render=()=>root.render(React.createElement(Detail,{key:product._id,productData:product,purchaseBlocked:false,marketplaceOffers:false,preferredOffer}));
 try{
  // A size-only deep link (no seller param) preselects that bottle on the
  // tenant's own listing — the clicked price is the price the page shows.
  preferredOffer={seller:'',size:'mini'};
  await React.act(async()=>render());
  assert.equal(button('20cl').getAttribute('aria-pressed'),'true','size-only deep link preselects on a tenant storefront');
  assert.match(button('Add to cart').textContent,/₦8,200/);
  await React.act(async()=>button('Add to cart').click());
  assert.equal(added[6],'mini');assert.equal(added[7],'a');
  assert.equal(added[3],'Harbour Wines','the only seller is the tenant itself');

  // An unavailable deep-linked bottle falls back with the same notice the
  // marketplace shows — no silent default.
  preferredOffer={seller:'',size:'deleted'};
  await React.act(async()=>render());
  assert.match(document.body.textContent,/suggested seller or size is unavailable/);
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true');

  // No deep link → no notice, representative default unchanged.
  preferredOffer=undefined;
  await React.act(async()=>render());
  assert.doesNotMatch(document.body.textContent,/suggested seller or size is unavailable/);
  assert.equal(button('70cl').getAttribute('aria-pressed'),'true');
 }finally{await React.act(async()=>root.unmount());dom.window.close();Object.assign(global,previous);}
});
