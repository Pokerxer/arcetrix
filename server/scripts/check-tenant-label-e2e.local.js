// Local end-to-end check of tenant labels + rename aliases, against a THROWAWAY
// replica set (127.0.0.1:27035). Uses the real services and models, no mocks.
'use strict';
const URI = 'mongodb://127.0.0.1:27035/label_e2e?replicaSet=watchE2E';
process.env.MONGODB_URI = URI; // dotenv never overrides an existing var
const S = '/Users/mac/Documents/drinksharbour/server/';
const req = (p) => require(S + p);
const mongoose = req('node_modules/mongoose');
const Product = req('models/Product'), SubProduct = req('models/SubProduct'), Tenant = req('models/Tenant');
const subSvc = req('services/subproduct.service');
const prodSvc = req('services/product.service');
const Order = req('models/Order');
const orderCtl = req('controllers/order.controller');
// Call an Express handler with a fake req/res (real controller + DB, no HTTP).
const callHandler = async (handler, reqObj) => {
  let err; const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } };
  await handler(reqObj, res, (e) => { err = e; });
  if (err) throw err;
  return res;
};

const oid = () => new mongoose.Types.ObjectId();
const results = [];
const check = (name, ok, detail) => { results.push({ ok: !!ok, name, detail }); };

(async () => {
  await mongoose.connect(URI);
  if (!/27035/.test(mongoose.connection.host + ':' + mongoose.connection.port)) throw new Error('not on scratch DB');
  await mongoose.connection.dropDatabase();
  const mkTenant = async (slug) => {
    const t = { _id: oid(), name: slug, slug, businessType: 'liquor_store', status: 'approved', subscriptionStatus: 'active',
      plan: 'pro', revenueModel: 'markup', markupPercentage: 0, contactEmail: `${slug}@example.test` };
    await Tenant.collection.insertOne(t); return t;
  };
  const A = await mkTenant('tenant-a'), B = await mkTenant('tenant-b');
  const tenantUser = (t) => ({ _id: oid(), role: 'tenant_owner', tenant: t._id });
  const admin = { _id: oid(), role: 'super_admin' };

  const create = (t, name) => subSvc.createSubProductCore({
    createNewProduct: true, newProductData: { name, type: 'cognac' }, sizes: [], sellWithoutSizeVariants: true,
    baseSellingPrice: 50000, costPrice: 40000,
  }, String(t._id), tenantUser(t));

  // 1. Tenant A submits a misspelled product
  const subA = await create(A, 'Henkessy');
  const subADoc = await SubProduct.findById(subA._id || subA.subProduct?._id || subA.data?._id).lean();
  const p0 = await Product.findById(subADoc.product).lean();
  check('A: listing label = typed name', subADoc.tenantLabel === 'Henkessy', subADoc.tenantLabel);
  check('A: product submittedName saved', p0.submittedName === 'Henkessy', p0.submittedName);
  check('A: product is pending', p0.status === 'pending', p0.status);

  // 2. Admin renames, then approves
  await prodSvc.updateProduct(String(p0._id), { name: 'Hennessy VSOP 70cl' }, admin);
  await prodSvc.approveProduct(String(p0._id), admin);
  const p1 = await Product.findById(p0._id).lean();
  check('Admin: canonical name changed', p1.name === 'Hennessy VSOP 70cl', p1.name);
  check('Admin: approved', p1.status === 'approved', p1.status);
  check('Admin: old name kept as alias', (p1.nameAliases || []).some((a) => /henkessy/i.test(a.name || a)), JSON.stringify(p1.nameAliases));
  check('Admin: submittedName untouched', p1.submittedName === 'Henkessy', p1.submittedName);

  // 3. Tenant A still sees their own name in their listing list
  const mine = await subSvc.getMySubProducts(String(A._id), { page: 1, limit: 20 });
  const rows = mine.subProducts || mine.data || mine.items || mine.docs || mine;
  const row = (Array.isArray(rows) ? rows : []).find((r) => String(r._id) === String(subADoc._id));
  check('A: list row keeps tenantLabel', row && row.tenantLabel === 'Henkessy', row && row.tenantLabel);
  check('A: list row carries platform name', row && (row.product?.name === 'Hennessy VSOP 70cl'), row && row.product?.name);

  // 4. Tenant B types the OLD name -> must link to the same product, not a duplicate
  let subB, errB;
  try { subB = await create(B, 'Henkessy'); } catch (e) { errB = e.message; }
  const subBDoc = subB ? await SubProduct.findOne({ tenant: B._id }).lean() : null;
  const productCount = await Product.countDocuments({});
  check('B: old name links to same product', subBDoc && String(subBDoc.product) === String(p0._id), errB || String(subBDoc?.product));
  check('B: no duplicate product created', productCount === 1, `products=${productCount}`);

  // 4a. POS: the till catalogue row shows the tenant's name (same helper the POS controller uses)
  const { withTenantProductName } = req('utils/tenantLabel');
  const tillRow = withTenantProductName(await SubProduct.findById(subADoc._id).populate('product', 'name').lean());
  check('POS: till shows tenant name', tillRow.product.name === 'Henkessy' && tillRow.product.platformName === 'Hennessy VSOP 70cl', `${tillRow.product.name} / ${tillRow.product.platformName}`);

  // 4c. Order history (2026-12-07): an order saved BEFORE a rename shows the
  // tenant's CURRENT name on tenant read paths; customers keep the platform name.
  const customerId = oid();
  const orderId = oid();
  await Order.collection.insertOne({
    _id: orderId, orderNumber: 'E2E-LABEL-1', user: customerId, source: 'pos', status: 'delivered', paymentStatus: 'paid',
    totalAmount: 50000, subtotal: 50000, placedAt: new Date(), createdAt: new Date(),
    items: [{ _id: oid(), tenant: A._id, product: p0._id, subproduct: subADoc._id, quantity: 1, priceAtPurchase: 50000, itemSubtotal: 50000 }],
  });

  // 4d. Name-match score: an unrelated rename is rejected, a close one accepted
  let lowErr = null;
  try {
    await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Jameson' }, String(A._id), tenantUser(A));
  } catch (e) { lowErr = e; }
  const afterLow = await SubProduct.findById(subADoc._id).lean();
  check('Score: unrelated rename rejected with its score', lowErr && /\d+% match/.test(lowErr.message) && lowErr.statusCode === 400, lowErr && lowErr.message);
  check('Score: rejected rename not saved', afterLow.tenantLabel === 'Henkessy', afterLow.tenantLabel);
  await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Hennesy Special' }, String(A._id), tenantUser(A));
  const afterGood = await SubProduct.findById(subADoc._id).lean();
  check('Score: close rename accepted', afterGood.tenantLabel === 'Hennesy Special', afterGood.tenantLabel);

  const ownerA = tenantUser(A);
  const detail = await callHandler(orderCtl.getOrder, { params: { id: String(orderId) }, query: {}, headers: {}, user: ownerA });
  const dItem = detail.body.data.order.items[0];
  check('History: tenant order detail shows NEW tenant name', dItem.product.name === 'Hennesy Special' && dItem.product.platformName === 'Hennessy VSOP 70cl', `${dItem.product.name} / ${dItem.product.platformName}`);
  const list = await callHandler(orderCtl.getAllOrders, { query: {}, headers: {}, user: ownerA });
  const lItem = list.body.data.orders.find((o) => String(o._id) === String(orderId))?.items[0];
  check('History: tenant order list shows NEW tenant name', lItem && lItem.product.name === 'Hennesy Special', lItem && lItem.product.name);
  const cust = await callHandler(orderCtl.getOrder, { params: { id: String(orderId) }, query: {}, headers: {}, user: { _id: customerId, role: 'customer' } });
  check('History: customer still sees platform name', cust.body.data.order.items[0].product.name === 'Hennessy VSOP 70cl', cust.body.data.order.items[0].product.name);
  await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Henkessy' }, String(A._id), tenantUser(A));

  // 4b. Relink guard: label records its product; a relink makes it stale
  check('A: label recorded for its product', String(subADoc.tenantLabelProduct) === String(p0._id), String(subADoc.tenantLabelProduct));
  const other = oid();
  await Product.collection.insertOne({ _id: other, name: 'Jameson 70cl', slug: 'jameson-70cl', type: 'whiskey', status: 'approved' });
  await SubProduct.collection.updateOne({ _id: subADoc._id }, { $set: { product: other } }); // simulated merge/relink
  await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Henkessy', tenantNotes: 'price edit' }, String(A._id), tenantUser(A));
  let relinked = await SubProduct.findById(subADoc._id).lean();
  const staleRow = withTenantProductName(await SubProduct.findById(subADoc._id).populate('product', 'name').lean());
  check('POS: stale name not shown at till', staleRow.product.name === 'Jameson 70cl', staleRow.product.name);
  check('Relink: unrelated save keeps label stale', String(relinked.tenantLabelProduct) === String(p0._id), String(relinked.tenantLabelProduct));
  // Keeping "Henkessy" for Jameson scores far under 40% -> rejected, stays stale.
  let keepErr = null;
  try {
    await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Henkessy', tenantLabelKeep: true }, String(A._id), tenantUser(A));
  } catch (e) { keepErr = e; }
  relinked = await SubProduct.findById(subADoc._id).lean();
  check('Relink: Keep my name for an unrelated product rejected', keepErr && /% match/.test(keepErr.message) && String(relinked.tenantLabelProduct) === String(p0._id), keepErr && keepErr.message);
  await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: 'Jamesn' }, String(A._id), tenantUser(A));
  relinked = await SubProduct.findById(subADoc._id).lean();
  check('Relink: a new related name is recorded for the new product', relinked.tenantLabel === 'Jamesn' && String(relinked.tenantLabelProduct) === String(other), String(relinked.tenantLabelProduct));

  // 5. Tenant A clears label -> follows platform name
  await subSvc.updateSubProduct(String(subADoc._id), { tenantLabel: '' }, String(A._id), tenantUser(A));
  const cleared = await SubProduct.findById(subADoc._id).lean();
  check('A: clearing label sets null', cleared.tenantLabel === null && cleared.tenantLabelProduct === null, String(cleared.tenantLabel) + '/' + String(cleared.tenantLabelProduct));

  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`);
  console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
  await mongoose.disconnect(); process.exit(0);
})().catch(async (e) => { for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`); console.error('ERROR', e.stack); process.exit(1); });
