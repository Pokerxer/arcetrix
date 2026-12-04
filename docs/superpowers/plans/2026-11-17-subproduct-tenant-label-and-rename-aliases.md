# Tenant Label + Rename Alias Chain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tenants keep their own recognizable listing label (`SubProduct.tenantLabel`), platform-admin renames are captured into a `Product.nameAliases` chain so the catalogue dedup guard keeps matching old names, and decision notifications tell the tenant "submitted as X → approved as Y".

**Architecture:** `Product.name` remains the single canonical public name. A nullable `tenantLabel` on SubProduct follows the codebase's override pattern (`null` = show `Product.name`; the tenant's "Use platform name" action clears it). Renames capture the previous name into an append-only `nameAliases` array; the link-by-name guard gains a deterministic two-step lookup (exact name first, alias/submittedName fallback under the same tenant-scope conditions). Spec: `docs/superpowers/specs/2026-11-17-subproduct-tenant-label-and-rename-aliases-design.md`.

**Tech Stack:** Node.js + Express + Mongoose (server), `node:test` + `t.mock.method` (server tests, no live DB), Next.js + TypeScript + RizzUI + vitest (admin app).

## Execution Addendum — Commit Policy (2026-11-18, in-place execution)

The working tree carries large unrelated in-flight user work. Four files the plan edits are already
user-modified (regions do NOT overlap the plan's hooks; plan line numbers match the current working tree):

- `server/services/product.service.js` (Tasks 5, 6, 7)
- `server/services/subproduct.service.js` (Tasks 3, 4, 9)
- `client/apps/admin/src/utils/transformers/subProduct.transformer.ts` (Task 10)

**Policy:** per-task commits include ONLY the task's NEW files plus tracked-and-currently-clean files the
task edits. The three shared files above are edited but NEVER committed by any task — their edits
accumulate uncommitted for the user to review and commit together with their own work at the end.
Never `git add -A`/`git add .`/`git commit -a`; always exact paths. Before committing a listed file,
run `git status --porcelain <file>` — if it shows changes you did not make, do not commit it; report.

Per-task commit lists:

| Task | Commit these only | Never commit |
|---|---|---|
| 1 | `server/utils/nameAliases.js`, `server/__tests__/nameAliases.test.js` | — |
| 2 | `server/models/Product.js`, `server/models/SubProduct.js`, `server/__tests__/productNameProvenance.model.test.js` | — |
| 3 | `server/__tests__/subproductTenantLabel.test.js` | `server/services/subproduct.service.js` |
| 4 | `server/__tests__/subproductCatalogueLink.test.js`, `server/__tests__/subproductCatalogueAlias.test.js` | `server/services/subproduct.service.js` |
| 5 | `server/controllers/product.controller.js`, `server/__tests__/productRenameAliases.test.js`, `server/__tests__/productRenameAudit.test.js` | `server/services/product.service.js` |
| 6 | `server/__tests__/productRenameAliases.test.js` | `server/services/product.service.js` |
| 7 | `server/__tests__/productRenameAliases.test.js` | `server/services/product.service.js` |
| 8 | `server/services/notification.service.js`, `server/__tests__/productDecisionMessage.test.js` | — |
| 9 | `server/__tests__/subproductTenantLabelUpdate.test.js` | `server/services/subproduct.service.js` |
| 10 | `client/apps/admin/src/services/subproduct.service.ts`, `client/apps/admin/src/services/product.service.ts`, `client/apps/admin/src/validators/sub-product.schema.ts`, `client/apps/admin/src/utils/format-zod-errors.ts`, `client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/form-utils.ts` | `client/apps/admin/src/utils/transformers/subProduct.transformer.ts` |
| 11 | exact file paths under `sub-product-list/` (`filtering.ts`, `filtering.test.ts`, `columns.tsx`, `table.tsx`, `components/ProductGridCard.tsx`, `components/ProductGridCardCompact.tsx`, `components/ProductGridCard.test.tsx`) — directory adds forbidden (untracked user files live there) | — |
| 12 | exact paths: `product-details.tsx`, `product-details-summary.tsx`, `create-edit/tenant-overrides.tsx` — directory adds forbidden | — |
| 13 | exact paths: `pending-queue/columns.tsx`, `pending-queue.test.tsx` | — |
| 14 | `docs/superpowers/specs/RESUME-2026-11-17-subproduct-tenant-label.md` (needs `-f`), NEW memory file `docs/memory/tenant-label-rename.md` (create new; existing `docs/memory/*` files are user-modified — never commit them) | — |

## Global Constraints

- `Product.name` is the only public/marketplace name. No `name` field is added to SubProduct — only `tenantLabel` (tenant-facing, admin never writes it).
- Override semantics: `tenantLabel: null` means "follow the canonical name". The switch action **clears** the label; it never snapshots `Product.name` into it.
- `nameAliases` is append-only and automatic; no admin UI edits it.
- Server tests: `cd server && node --test '__tests__/*.test.js'` (full suite, per AGENTS.md; `npm test` is broken). Single file: `cd server && node --test __tests__/<file>.test.js`.
- Client tests: `cd client/apps/admin && npx vitest run <file>`.
- Server unit tests use **no live DB**: mock model statics with `t.mock.method(Model, 'static', fn)`. When the service **destructures** a util at load time (`generateSKU` from `../utils/skuGenerator`, `generateEmbedding` from `../utils/embeddings`), patch the module property **before** `require`-ing the service — node:test runs each file in its own process, so the patch cannot leak.
- No new runtime dependencies (standalone runtime agreement). No changes to SKU, currency, or pricing logic.
- Commits: conventional style (`feat:`, `test:`, `fix:`, `chore:`).
- The repo's `.gitignore` ignores `superpowers/` — plan/spec files are committed with `git add -f` (existing repo convention).

---

### Task 1: `captureNameAlias` helper

**Files:**
- Create: `server/utils/nameAliases.js`
- Test: `server/__tests__/nameAliases.test.js`

**Interfaces:**
- Consumes: nothing (pure function).
- Produces: `captureNameAlias(product, previousName) → boolean` (mutates `product.nameAliases`; returns `true` when a new alias was stored). Used by Tasks 5, 6, 7.

- [x] **Step 1: Write the failing test**

```js
// server/__tests__/nameAliases.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { captureNameAlias } = require('../utils/nameAliases');

test('captures the previous name on rename', () => {
  const product = { name: 'Hennessy VSOP 70cl', nameAliases: [] };
  assert.equal(captureNameAlias(product, 'Henkessy'), true);
  assert.deepEqual(product.nameAliases, ['Henkessy']);
});

test('ignores empty and same-as-current previous names', () => {
  const product = { name: 'Wine', nameAliases: [] };
  assert.equal(captureNameAlias(product, '   '), false);
  assert.equal(captureNameAlias(product, undefined), false);
  assert.equal(captureNameAlias(product, 'wine'), false, 'case-insensitive self-match');
  assert.deepEqual(product.nameAliases, []);
});

test('dedupes case-insensitively and keeps the first casing', () => {
  const product = { name: 'Current', nameAliases: ['Henkessy'] };
  assert.equal(captureNameAlias(product, 'HENKESSY'), false);
  assert.deepEqual(product.nameAliases, ['Henkessy']);
});

test('rename-back removes the alias that equals the current name', () => {
  // Product was A → B → back to A. Alias 'A' must not survive alongside name 'A'.
  const product = { name: 'A', nameAliases: ['A', 'B'] };
  captureNameAlias(product, 'B');
  assert.deepEqual(product.nameAliases, ['B']);
});

test('creates the aliases array when absent', () => {
  const product = { name: 'New' };
  assert.equal(captureNameAlias(product, 'Old'), true);
  assert.deepEqual(product.nameAliases, ['Old']);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/nameAliases.test.js`
Expected: FAIL — `Cannot find module '../utils/nameAliases'`

- [x] **Step 3: Write the implementation**

```js
// server/utils/nameAliases.js
//
// Append-only rename chain on Product.nameAliases (spec
// docs/superpowers/specs/2026-11-17-subproduct-tenant-label-and-rename-aliases-design.md).
// Every platform-admin rename captures the previous name so the SubProduct
// link-by-name guard keeps resolving names tenants still type. Mutates the
// product doc; returns true when a new alias was stored.

function captureNameAlias(product, previousName) {
  if (!product) return false;
  const trimmed = typeof previousName === 'string' ? previousName.trim() : '';
  if (!trimmed) return false;

  const currentKey = String(product.name || '').trim().toLowerCase();
  if (currentKey && trimmed.toLowerCase() === currentKey) return false;

  const aliases = Array.isArray(product.nameAliases) ? product.nameAliases.slice() : [];
  // Rename-back rule: an alias equal to the CURRENT name must never survive.
  const kept = aliases.filter(
    (alias) => String(alias || '').trim().toLowerCase() !== currentKey
  );
  const exists = kept.some(
    (alias) => String(alias || '').trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (!exists) kept.push(trimmed);
  product.nameAliases = kept;
  return !exists;
}

module.exports = { captureNameAlias };
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd server && node --test __tests__/nameAliases.test.js`
Expected: PASS (5 tests)

- [x] **Step 5: Commit**

```bash
git add server/utils/nameAliases.js server/__tests__/nameAliases.test.js
git commit -m "feat(catalogue): nameAliases capture helper for product renames"
```

---

### Task 2: Schema fields — `Product.submittedName`/`nameAliases`, `SubProduct.tenantLabel`

**Files:**
- Modify: `server/models/Product.js` (identification block, after `sku` ~line 88)
- Modify: `server/models/SubProduct.js` (override block, after `tenantNotes` ~line 199)
- Test: `server/__tests__/productNameProvenance.model.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: schema paths used by every later task: `Product.submittedName` (String, max 200), `Product.nameAliases` ([String], max 200 each), `SubProduct.tenantLabel` (String max 200, default `null`).

- [x] **Step 1: Write the failing test**

```js
// server/__tests__/productNameProvenance.model.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');

test('Product carries rename provenance fields', () => {
  const submitted = Product.schema.path('submittedName');
  const aliases = Product.schema.path('nameAliases');
  assert.ok(submitted, 'submittedName exists');
  assert.ok(aliases, 'nameAliases exists');
  assert.equal(submitted.options.maxlength, 200);
  assert.equal(aliases.caster.options.maxlength, 200);
});

test('SubProduct.tenantLabel defaults to null (follow canonical name)', () => {
  const label = SubProduct.schema.path('tenantLabel');
  assert.ok(label, 'tenantLabel exists');
  assert.equal(label.options.maxlength, 200);
  assert.equal(label.options.default, null);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/productNameProvenance.model.test.js`
Expected: FAIL — `submittedName exists` assertion fails (path undefined)

- [x] **Step 3: Add the fields**

In `server/models/Product.js`, inside the identification block right after `sku` (line ~88):

```js
    // Exactly what the submitting tenant typed, captured at creation (spec
    // 2026-11-17). Immutable to admin edits; shown in the review queue and
    // used by decision notifications so a rename is always traceable to the
    // tenant's submission. Admin-created/imported products leave it empty.
    submittedName: {
      type: String,
      trim: true,
      maxlength: [200, 'Submitted name cannot exceed 200 characters'],
    },

    // Previous names, captured automatically on every admin rename and on
    // approval when the final name differs from submittedName. Append-only;
    // matched by the SubProduct link-by-name guard so renamed products keep
    // deduplicating against the old names tenants still type.
    nameAliases: [{
      type: String,
      trim: true,
      maxlength: [200, 'Name alias cannot exceed 200 characters'],
    }],
```

In `server/models/SubProduct.js`, right after `tenantNotes` (line ~199):

```js
    // Tenant's own display label for this listing (spec 2026-11-17). Filled
    // at creation with the name the tenant typed so a platform-admin rename
    // never erases the name they know. null = show the canonical Product.name;
    // the tenant's "Use platform name" action sets null (they then follow
    // future renames too). Tenant-editable only — admins never write it.
    tenantLabel: {
      type: String,
      trim: true,
      maxlength: [200, 'Listing label cannot exceed 200 characters'],
      default: null,
    },
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd server && node --test __tests__/productNameProvenance.model.test.js`
Expected: PASS (2 tests)

- [x] **Step 5: Commit**

```bash
git add server/models/Product.js server/models/SubProduct.js server/__tests__/productNameProvenance.model.test.js
git commit -m "feat(catalogue): submittedName/nameAliases on Product, tenantLabel on SubProduct"
```

---

### Task 3: Creation provenance — set `submittedName` and `tenantLabel` at tenant creation

**Files:**
- Modify: `server/services/subproduct.service.js` (productPayload ~line 741, subProductPayload ~line 892)
- Test: `server/__tests__/subproductTenantLabel.test.js`

**Interfaces:**
- Consumes: Task 2 schema fields.
- Produces: created Products carry `submittedName` = typed name; created SubProducts carry `tenantLabel` = typed name (only when the form submitted a typed name — `newProductData` present). Later tasks and the UI rely on this.

- [x] **Step 1: Write the failing test**

```js
// server/__tests__/subproductTenantLabel.test.js
//
// Creation provenance (spec 2026-11-17): when a tenant submits a listing with
// no matching central product, the exact string they typed must survive on
// BOTH records — Product.submittedName (provenance for review + notifications)
// and SubProduct.tenantLabel (the name the tenant keeps seeing).
//
// Load-order note: subproduct.service.js destructures generateSKU from
// ../utils/skuGenerator at require time, so the patch must precede the
// service require. node:test runs this file in its own process — no leak.
const skuGenerator = require('../utils/skuGenerator');
skuGenerator.generateSKU = async () => 'TEST-SKU-0001';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Tenant = require('../models/Tenant');
const Brand = require('../models/Brand');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const tenantRoles = { role: 'tenant_owner', _id: oid() };
const SENTINEL = new Error('halt-tenant-label-test');

const priorFlagValue = process.env.GENERAL_CATALOG_SCOPE_ENABLED;

function baseNewProductArgs() {
  return {
    createNewProduct: true,
    newProductData: { name: 'Adaeze Palm Wine', type: 'wine' },
    sizes: [],
    sellWithoutSizeVariants: true,
  };
}

// Drives createSubProductCore to the SubProduct.create step and halts there,
// capturing both payloads. Product.create resolves (no real DB); SubProduct
// models are object mocks; Tenant.findById returns null (default pricing).
async function capturePayloads(t, { flag = false } = {}) {
  if (flag) process.env.GENERAL_CATALOG_SCOPE_ENABLED = 'true';
  const captured = { productPayloads: [], subPayloads: [], thrown: null };
  const queryChain = (reject) => ({
    select: () => ({ lean: async () => reject || null }),
    lean: async () => reject || null,
  });
  const fakeProduct = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Adaeze Palm Wine',
    toObject() {
      return { _id: this._id, name: this.name };
    },
  };
  try {
    t.mock.method(Brand, 'findOne', () => queryChain(null));
    t.mock.method(Product, 'findOne', (query) => {
      captured.productPayloads.push({ __query: JSON.parse(JSON.stringify(query)) });
      return queryChain(null);
    });
    t.mock.method(Product, 'create', (payload) => {
      captured.productPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.resolve(fakeProduct);
    });
    t.mock.method(SubProduct, 'findOne', () => queryChain(null));
    t.mock.method(SubProduct, 'create', (payload) => {
      captured.subPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.reject(SENTINEL);
    });
    t.mock.method(Tenant, 'findById', () => Promise.resolve(null));
    try {
      await service.createSubProductCore(baseNewProductArgs(), tenantId, tenantRoles);
    } catch (error) {
      captured.thrown = error;
    }
  } finally {
    if (priorFlagValue === undefined) delete process.env.GENERAL_CATALOG_SCOPE_ENABLED;
    else process.env.GENERAL_CATALOG_SCOPE_ENABLED = priorFlagValue;
  }
  return captured;
}

test('creation stores the typed name as submittedName on the Product', async (t) => {
  const captured = await capturePayloads(t);
  assert.equal(captured.thrown, SENTINEL);
  // The findOne mock also records query objects into productPayloads — match
  // on submittedName (queries never carry it) to select the create payload.
  const productPayload = captured.productPayloads.find((p) => p.submittedName);
  assert.ok(productPayload, 'Product.create payload captured');
  assert.equal(productPayload.submittedName, 'Adaeze Palm Wine');
  assert.equal(productPayload.name, 'Adaeze Palm Wine');
});

test('creation stores the typed name as tenantLabel on the SubProduct', async (t) => {
  const captured = await capturePayloads(t);
  assert.equal(captured.thrown, SENTINEL);
  const subPayload = captured.subPayloads[0];
  assert.equal(subPayload.tenantLabel, 'Adaeze Palm Wine');
  assert.equal(String(subPayload.tenant), tenantId);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/subproductTenantLabel.test.js`
Expected: FAIL — `productPayload.submittedName` is `undefined`

- [x] **Step 3: Add the payload fields**

In `server/services/subproduct.service.js`, in the `productPayload` object (line ~741), add after `name: newProductData.name,`:

```js
      // Provenance (spec 2026-11-17): keep exactly what the tenant typed so
      // review edits and notifications can reference the original name.
      submittedName: String(newProductData.name || '').trim(),
```

In the `subProductPayload` object (line ~892), add after `tenantNotes,` (line ~924):

```js
    // Tenant's own label (spec 2026-11-17): the typed name follows the
    // listing even if a platform admin later renames the central Product.
    // Only set when the form carried a typed name (newProductData present) —
    // linking to an existing product keeps the label empty (= canonical name).
    tenantLabel: newProductData ? String(newProductData.name || '').trim() : null,
```

- [x] **Step 4: Run tests to verify they pass and the existing suite is intact**

Run: `cd server && node --test __tests__/subproductTenantLabel.test.js && node --test __tests__/subproductCatalogueLink.test.js`
Expected: PASS (new file 2 tests; catalogue-link file unchanged — its lookup-count assertion is updated in Task 4)

- [x] **Step 5: Commit**

```bash
git add server/services/subproduct.service.js server/__tests__/subproductTenantLabel.test.js
git commit -m "feat(catalogue): capture submittedName + tenantLabel at tenant submission"
```

---

### Task 4: Two-step link-by-name guard (exact name → alias fallback)

**Files:**
- Modify: `server/services/subproduct.service.js` (~lines 695-704)
- Modify: `server/__tests__/subproductCatalogueLink.test.js` (lookup-count + fallback-shape assertions)
- Test: `server/__tests__/subproductCatalogueAlias.test.js`

**Interfaces:**
- Consumes: Task 2 fields (`nameAliases`, `submittedName`).
- Produces: deterministic resolution — an exact current-name match always wins; aliases/submittedName only fill the gap. Same tenant-scope `$or` in both steps.

- [x] **Step 1: Update the existing harness expectations (failing first)**

In `server/__tests__/subproductCatalogueLink.test.js`, replace the first test body:

```js
test('link-by-name never matches another tenant pending or tenant-private rows', async t => {
  const captured = await captureCreate(t);
  assert.equal(captured.thrown, SENTINEL);
  // Two-step lookup (spec 2026-11-17): exact name first, alias fallback second.
  assert.equal(captured.findOneQueries.length, 2, 'name lookup then alias fallback');
  const [nameQuery, aliasQuery] = captured.findOneQueries;
  assert.ok(nameQuery.name, 'first lookup filters by name');
  assert.deepStrictEqual(
    JSON.stringify(nameQuery.$or),
    JSON.stringify([
      { status: 'approved', publicationScope: { $ne: 'tenant_private' } },
      { owningTenant: tenantId },
      { submittingTenant: tenantId },
    ]),
    JSON.stringify(nameQuery.$or)
  );
  assert.ok(!('status' in nameQuery), 'status cannot exclude own-pending candidates');
  // Fallback must target the rename chain under the SAME scope conditions.
  assert.equal(aliasQuery.name, undefined, 'fallback must not repeat the name filter');
  const aliasText = JSON.stringify(aliasQuery.$and);
  assert.ok(aliasText.includes('nameAliases'), aliasText);
  assert.ok(aliasText.includes('submittedName'), aliasText);
  assert.ok(
    aliasText.includes(JSON.stringify({ status: 'approved', publicationScope: { $ne: 'tenant_private' } })),
    'fallback keeps the canonical-approved scope clause'
  );
  assert.ok(aliasText.includes(JSON.stringify({ owningTenant: tenantId })), aliasText);
});
```

Run: `cd server && node --test __tests__/subproductCatalogueLink.test.js`
Expected: FAIL — `captured.findOneQueries.length` is 1 (service has one lookup)

- [x] **Step 2: Implement the two-step lookup**

In `server/services/subproduct.service.js`, replace lines ~695-704:

```js
    const escapeRegexLocal = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const catalogueScope = require('../constants/catalogScope');
    const trimmedName = String(newProductData.name || '').trim();
    const nameRegex = new RegExp(`^${escapeRegexLocal(trimmedName)}$`, 'i');
    const scopeConditions = [
      { status: 'approved', publicationScope: { $ne: catalogueScope.TENANT_PRIVATE } },
      { owningTenant: tenantObjectId },
      { submittingTenant: tenantObjectId },
    ];
    // Step 1 — canonical name match (pre-existing behaviour).
    let existingProductByName = await Product.findOne({
      name: nameRegex,
      $or: scopeConditions,
    }).select('_id name status publicationScope owningTenant').lean();

    // Step 2 — rename chain (spec 2026-11-17): a platform-admin rename must
    // not orphan the old name. Only when no canonical name matched, look at
    // nameAliases/submittedName under the SAME tenant-scope conditions, so
    // typing a previous name still links to the renamed identity instead of
    // creating a duplicate central Product. Exact name wins deterministically
    // because step 2 only runs when step 1 missed.
    if (!existingProductByName) {
      existingProductByName = await Product.findOne({
        $and: [
          { $or: [{ nameAliases: nameRegex }, { submittedName: nameRegex }] },
          { $or: scopeConditions },
        ],
      }).select('_id name status publicationScope owningTenant').lean();
    }
```

- [x] **Step 3: Write the fallback + precedence tests**

```js
// server/__tests__/subproductCatalogueAlias.test.js
const skuGenerator = require('../utils/skuGenerator');
skuGenerator.generateSKU = async () => 'TEST-SKU-0001';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Tenant = require('../models/Tenant');
const Brand = require('../models/Brand');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const tenantRoles = { role: 'tenant_owner', _id: oid() };
const SENTINEL = new Error('halt-alias-test');

function baseNewProductArgs() {
  return {
    createNewProduct: true,
    newProductData: { name: 'Henkessy', type: 'spirit' },
    sizes: [],
    sellWithoutSizeVariants: true,
  };
}

// nameResults: queue of values returned by Product.findOne(...).lean() —
// first entry answers the exact-name lookup, second the alias fallback.
async function runGuard(t, nameResults, { flag = false } = {}) {
  const prior = process.env.GENERAL_CATALOG_SCOPE_ENABLED;
  if (flag) process.env.GENERAL_CATALOG_SCOPE_ENABLED = 'true';
  const captured = { findOneQueries: [], createPayloads: [], subPayloads: [] };
  const queue = [...nameResults];
  const queryChain = (value) => ({
    select: () => ({ lean: async () => value }),
    lean: async () => value,
  });
  const fakeProduct = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Renamed Product',
    toObject() { return { _id: this._id, name: this.name }; },
  };
  try {
    t.mock.method(Brand, 'findOne', () => queryChain(null));
    t.mock.method(Product, 'findOne', (query) => {
      captured.findOneQueries.push(JSON.parse(JSON.stringify(query)));
      return queryChain(queue.shift() || null);
    });
    t.mock.method(Product, 'create', (payload) => {
      captured.createPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.resolve(fakeProduct);
    });
    t.mock.method(SubProduct, 'findOne', () => queryChain(null));
    t.mock.method(SubProduct, 'create', (payload) => {
      captured.subPayloads.push(JSON.parse(JSON.stringify(payload)));
      return Promise.reject(SENTINEL);
    });
    t.mock.method(Tenant, 'findById', () => Promise.resolve(null));
    try {
      await service.createSubProductCore(baseNewProductArgs(), tenantId, tenantRoles);
    } catch (error) {
      assert.equal(error, SENTINEL);
    }
  } finally {
    if (prior === undefined) delete process.env.GENERAL_CATALOG_SCOPE_ENABLED;
    else process.env.GENERAL_CATALOG_SCOPE_ENABLED = prior;
  }
  return captured;
}

test('a name captured in nameAliases links to the renamed product', async (t) => {
  const renamedProduct = { _id: new mongoose.Types.ObjectId(), name: 'Hennessy VSOP', status: 'approved' };
  const captured = await runGuard(t, [null, renamedProduct]);
  // Fallback found the product → NO duplicate Product.create call.
  assert.equal(captured.createPayloads.length, 0, 'no duplicate central product');
  assert.equal(captured.subPayloads.length, 1, 'SubProduct links to the renamed product');
  const aliasQuery = captured.findOneQueries[1];
  assert.ok(JSON.stringify(aliasQuery.$and).includes('nameAliases'));
});

test('submittedName matches when no canonical name hit', async (t) => {
  const renamedProduct = { _id: new mongoose.Types.ObjectId(), name: 'Hennessy VSOP', status: 'approved' };
  const captured = await runGuard(t, [null, renamedProduct]);
  const aliasText = JSON.stringify(captured.findOneQueries[1].$and);
  assert.ok(aliasText.includes('submittedName'), aliasText);
});

test('an exact current-name hit short-circuits before the alias lookup', async (t) => {
  const exact = { _id: new mongoose.Types.ObjectId(), name: 'Henkessy', status: 'approved' };
  const captured = await runGuard(t, [exact]);
  assert.equal(captured.findOneQueries.length, 1, 'alias fallback never runs');
  assert.equal(captured.createPayloads.length, 0);
});

test('no match in either step creates the central product (unchanged)', async (t) => {
  const captured = await runGuard(t, [null, null]);
  assert.equal(captured.findOneQueries.length, 2);
  assert.equal(captured.createPayloads.length, 1);
  assert.equal(captured.createPayloads[0].submittedName, 'Henkessy');
});
```

- [x] **Step 4: Run all three test files**

Run: `cd server && node --test __tests__/subproductCatalogueAlias.test.js && node --test __tests__/subproductCatalogueLink.test.js && node --test __tests__/subproductTenantLabel.test.js`
Expected: PASS (4 + updated + 2)

- [x] **Step 5: Commit**

```bash
git add server/services/subproduct.service.js server/__tests__/subproductCatalogueLink.test.js server/__tests__/subproductCatalogueAlias.test.js
git commit -m "feat(catalogue): link-by-name resolves renamed products via nameAliases/submittedName"
```
<!-- 2026-11-18 execution: service edit left uncommitted per Execution Addendum commit policy (Task 4 row). -->

---

### Task 5: Rename capture in `updateProduct` + controller `PRODUCT_RENAME` audit

**Files:**
- Modify: `server/services/product.service.js` (module scope helper near top; STEP 6 ~line 1406)
- Modify: `server/controllers/product.controller.js` (`updateProduct` ~line 91)
- Test: `server/__tests__/productRenameAliases.test.js`

**Interfaces:**
- Consumes: Task 1 `captureNameAlias`.
- Produces: `applyProductRename(product, newName, { slug })` (module-scope in `product.service.js`, reused by Task 6); controller audit action `PRODUCT_RENAME` with `changes: { before: { name }, after: { name } }`.

- [x] **Step 1: Write the failing service test**

```js
// server/__tests__/productRenameAliases.test.js
// Load-order note: product.service.js destructures generateEmbedding from
// ../utils/embeddings at require time — patch before requiring the service.
const embeddings = require('../utils/embeddings');
embeddings.generateEmbedding = async () => [0.1, 0.2];

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const productService = require('../services/product.service');

const id = new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
const actor = { _id: 'admin1', role: 'super_admin' };

function fakeDoc(overrides = {}) {
  const saved = [];
  return {
    _id: id,
    name: 'Old Name',
    slug: 'old-name',
    status: 'pending',
    flavorProfile: [],
    tastingNotes: {},
    servingSuggestions: {},
    tags: [],
    brand: null,
    category: null,
    subCategory: null,
    isAlcoholic: true,
    save: async function () {
      saved.push({ name: this.name, slug: this.slug, aliases: [...(this.nameAliases || [])] });
    },
    ...overrides,
    __saved: saved,
  };
}

function stubLookups(t, doc) {
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    return { populate: () => ({ lean: async () => ({ ...doc }) }) };
  });
  t.mock.method(Product, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(SubProduct, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
}

test('rename captures the previous name into nameAliases and regenerates the slug', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'New Name' }, actor);
  assert.equal(doc.name, 'New Name');
  assert.notEqual(doc.slug, 'old-name', 'slug regenerated on rename');
  assert.deepEqual(doc.nameAliases, ['Old Name']);
  assert.deepEqual(doc.__saved, [{ name: 'New Name', slug: doc.slug, aliases: ['Old Name'] }]);
});

test('rename-back removes the alias matching the new current name', async (t) => {
  const doc = fakeDoc({ name: 'Brand B', slug: 'brand-b', nameAliases: ['Old Name', 'Brand B'] });
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'Old Name' }, actor);
  assert.equal(doc.name, 'Old Name');
  assert.deepEqual(doc.nameAliases, ['Brand B']);
});

test('same-name update performs no alias capture', async (t) => {
  const doc = fakeDoc();
  stubLookups(t, doc);
  await productService.updateProduct(String(id), { name: 'Old Name' }, actor);
  assert.deepEqual(doc.nameAliases, []);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: FAIL — `doc.nameAliases` is `[]` (no capture yet)

- [x] **Step 3: Implement the rename path**

In `server/services/product.service.js`, add a module-scope helper (place it directly above `const updateProduct = async (productId, updateData, user, tenant = null) => {` at line ~1267):

```js
// Shared rename path for updateProduct and bulkUpdateProducts (spec
// 2026-11-17): captures the previous name into nameAliases and regenerates a
// unique slug when the caller did not supply an explicit slug. Returns the
// previous name so callers can audit/notify.
const applyProductRename = async (product, newName, { slug } = {}) => {
  const previousName = product.name;
  product.name = String(newName || '').trim();
  if (slug === undefined || slug === null || slug === '') {
    product.slug = await generateUniqueSlug(
      product.name,
      async (testSlug) => {
        const exists = await Product.findOne({
          slug: testSlug,
          _id: { $ne: product._id },
          status: { $in: ['pending', 'approved'] },
        }).lean();
        return !!exists;
      }
    );
  }
  require('../utils/nameAliases').captureNameAlias(product, previousName);
  return previousName;
};
```

In `updateProduct`, replace the STEP 6 name block (lines ~1406-1424):

```js
  if (name !== undefined && name !== product.name) {
    shouldRegenerateEmbedding = true;
    await applyProductRename(product, name, { slug });
  }
```

(The explicit `if (slug !== undefined)` uniqueness block that follows stays exactly as it is.)

- [x] **Step 4: Run service tests to verify they pass**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: PASS (3 tests)

- [x] **Step 5: Write the failing controller-audit test**

```js
// server/__tests__/productRenameAudit.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const AuditLog = require('../models/AuditLog');
const Product = require('../models/Product');
const productService = require('../services/product.service');
const { updateProduct } = require('../controllers/product.controller');

function makeRes() {
  return {
    statusCode: null,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('controller logs PRODUCT_RENAME with before/after names', async (t) => {
  const entries = [];
  t.mock.method(Product, 'findById', () => ({
    select: () => ({ lean: async () => ({ name: 'Old Name' }) }),
  }));
  t.mock.method(productService, 'updateProduct', async () => ({ name: 'New Name' }));
  t.mock.method(AuditLog, 'create', async (entry) => {
    entries.push(entry);
    return entry;
  });
  const req = {
    params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
    body: { name: 'New Name' },
    user: { _id: 'admin1', role: 'super_admin' },
    tenant: null,
    ip: '127.0.0.1',
    headers: {},
  };
  const res = makeRes();
  await updateProduct(req, res);
  assert.equal(res.statusCode, 200);
  const entry = entries.find((e) => e.action === 'PRODUCT_RENAME');
  assert.ok(entry, 'audit entry written');
  assert.equal(entry.changes.before.name, 'Old Name');
  assert.equal(entry.changes.after.name, 'New Name');
});

test('no PRODUCT_RENAME entry when the name is unchanged', async (t) => {
  const entries = [];
  t.mock.method(Product, 'findById', () => ({
    select: () => ({ lean: async () => ({ name: 'Same' }) }),
  }));
  t.mock.method(productService, 'updateProduct', async () => ({ name: 'Same' }));
  t.mock.method(AuditLog, 'create', async (entry) => {
    entries.push(entry);
    return entry;
  });
  const req = {
    params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
    body: { name: 'Same' },
    user: { _id: 'admin1', role: 'super_admin' },
    tenant: null,
    ip: '127.0.0.1',
    headers: {},
  };
  await updateProduct(req, makeRes());
  assert.equal(entries.find((e) => e.action === 'PRODUCT_RENAME'), undefined);
});
```

- [x] **Step 6: Run controller test to verify it fails**

Run: `cd server && node --test __tests__/productRenameAudit.test.js`
Expected: FAIL — no `PRODUCT_RENAME` entry

- [x] **Step 7: Wire the audit in the controller**

In `server/controllers/product.controller.js`, replace the `updateProduct` body (lines ~91-103):

```js
const updateProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const tenant = req.tenant;

  // Rename provenance (spec 2026-11-17): capture the pre-update name so the
  // audit trail shows renames, mirroring the beforeProduct pattern used by
  // approveProduct below.
  const beforeProduct = await Product.findById(id).select('name').lean();

  const product = await productService.updateProduct(id, req.body, user, tenant);

  if (product?.name && beforeProduct?.name && beforeProduct.name !== product.name) {
    logPrivilegedAction(req, 'PRODUCT_RENAME', 'update', {
      targetType: 'Product',
      targetId: id,
      changes: { before: { name: beforeProduct.name }, after: { name: product.name } },
    });
  }

  res.status(200).json({
    success: true,
    message: 'Product updated successfully',
    data: { product },
  });
});
```

(`Product` is already imported in this controller — it is used by `approveProduct` line ~136.)

- [x] **Step 8: Run both test files and the neighbours**

Run: `cd server && node --test __tests__/productRenameAliases.test.js && node --test __tests__/productRenameAudit.test.js && node --test __tests__/productDecisionNotifications.test.js && node --test __tests__/productPendingAccess.test.js`
Expected: PASS

- [x] **Step 9: Commit**

```bash
git add server/services/product.service.js server/controllers/product.controller.js server/__tests__/productRenameAliases.test.js server/__tests__/productRenameAudit.test.js
git commit -m "feat(catalogue): capture rename aliases + PRODUCT_RENAME audit on product update"
```

---

### Task 6: Rename handling in `bulkUpdateProducts`

**Files:**
- Modify: `server/services/product.service.js` (`bulkUpdateProducts`, lines ~2687-2692)
- Test: extend `server/__tests__/productRenameAliases.test.js`

**Interfaces:**
- Consumes: Task 5 `applyProductRename`.
- Produces: bulk name changes go through the same alias+slug path (fixes the pre-existing gap where bulk renames skipped slug regeneration entirely).

- [x] **Step 1: Write the failing test** (append to `server/__tests__/productRenameAliases.test.js`)

```js
const productServiceBulk = require('../services/product.service');

test('bulkUpdateProducts routes name changes through the rename path', async (t) => {
  const doc = fakeDoc();
  let findByIdCalls = 0;
  t.mock.method(Product, 'findById', () => {
    findByIdCalls += 1;
    if (findByIdCalls === 1) return Promise.resolve(doc);
    return { populate: () => ({ lean: async () => ({ ...doc }) }) };
  });
  t.mock.method(Product, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(SubProduct, 'find', () => ({ select: () => ({ lean: async () => [] }) }));

  const result = await productServiceBulk.bulkUpdateProducts(
    [{ productId: String(id), name: 'New Name' }],
    actor
  );
  assert.equal(result.success, 1);
  assert.equal(doc.name, 'New Name');
  assert.notEqual(doc.slug, 'old-name', 'bulk rename regenerates the slug');
  assert.deepEqual(doc.nameAliases, ['Old Name']);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: FAIL — `doc.nameAliases` is `[]` (bulk path applies raw assignment)

- [x] **Step 3: Route the bulk rename through the helper**

In `bulkUpdateProducts` (line ~2687), replace:

```js
      // Apply updates
      Object.keys(updateData).forEach((key) => {
        if (updateData[key] !== undefined) {
          product[key] = updateData[key];
        }
      });
```

with:

```js
      // Name changes take the shared rename path (spec 2026-11-17): alias
      // capture + unique slug regeneration. Everything else stays raw.
      if (updateData.name !== undefined && updateData.name !== product.name) {
        await applyProductRename(product, updateData.name);
      }
      Object.keys(updateData).forEach((key) => {
        if (key === 'name') return; // handled by applyProductRename above
        if (updateData[key] !== undefined) {
          product[key] = updateData[key];
        }
      });
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: PASS (4 tests)

- [x] **Step 5: Commit**

```bash
git add server/services/product.service.js server/__tests__/productRenameAliases.test.js
git commit -m "fix(catalogue): bulk product renames capture aliases and regenerate slugs"
```

---

### Task 7: Approval captures `submittedName` into aliases

**Files:**
- Modify: `server/services/product.service.js` (`approveProduct`, before `await product.save()` at line ~2547)
- Test: extend `server/__tests__/productRenameAliases.test.js`

**Interfaces:**
- Consumes: Task 1 `captureNameAlias`; Task 2 `submittedName`.
- Produces: an approved product whose final name differs from the tenant's submission keeps the submitted name findable (idempotent with captures made during review edits).

- [x] **Step 1: Write the failing test** (append to `server/__tests__/productRenameAliases.test.js`)

```js
const productDecisionNotification = require('../services/productDecisionNotification');

test('approveProduct keeps the submitted name findable when the admin renamed it', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  const doc = fakeDoc({ name: 'Hennessy VSOP', submittedName: 'Henkessy', status: 'pending' });
  t.mock.method(Product, 'findById', () => Promise.resolve(doc));
  await productService.approveProduct(String(id), actor);
  assert.equal(doc.status, 'approved');
  assert.deepEqual(doc.nameAliases, ['Henkessy']);
});

test('approveProduct is idempotent with review-edit captures', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  // The rename already captured 'Henkessy' during review edits; approval must
  // not duplicate it.
  const doc = fakeDoc({
    name: 'Hennessy VSOP',
    submittedName: 'Henkessy',
    nameAliases: ['Henkessy'],
    status: 'pending',
  });
  t.mock.method(Product, 'findById', () => Promise.resolve(doc));
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  await productService.approveProduct(String(id), actor);
  assert.deepEqual(doc.nameAliases, ['Henkessy']);
});

test('approveProduct adds nothing when the name was never changed', async (t) => {
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  const doc = fakeDoc({ name: 'Same Name', submittedName: 'Same Name', status: 'pending' });
  t.mock.method(Product, 'findById', () => Promise.resolve(doc));
  t.mock.method(productDecisionNotification, 'notifyProductDecision', async () => {});
  await productService.approveProduct(String(id), actor);
  assert.deepEqual(doc.nameAliases, []);
});
```

Note: `approveProduct` calls `Product.findById` twice (initial fetch, then the final populate chain). The single mocked `findById` here returns the plain doc for the first call — the final populate-chain call also receives the same mock return value, which is fine because the test only asserts on the mutated `doc`.

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: FAIL — `doc.nameAliases` is `[]`

- [x] **Step 3: Implement the capture**

In `approveProduct`, insert immediately **before** `await product.save();` (line ~2547):

```js
  // Rename provenance (spec 2026-11-17): when the final approved name differs
  // from what the tenant submitted, keep the submitted name findable by the
  // link-by-name guard. No-op when equal; idempotent with captures made
  // during review edits.
  require('../utils/nameAliases').captureNameAlias(product, product.submittedName);
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd server && node --test __tests__/productRenameAliases.test.js`
Expected: PASS (7 tests)

- [x] **Step 5: Commit**

```bash
git add server/services/product.service.js server/__tests__/productRenameAliases.test.js
git commit -m "feat(catalogue): approval keeps submittedName findable via nameAliases"
```

---

### Task 8: Rename-aware decision notifications

**Files:**
- Modify: `server/services/notification.service.js` (helpers near the top; `sendProductApprovedNotification` ~line 264; `sendProductRejectedNotification` ~line 299)
- Test: `server/__tests__/productDecisionMessage.test.js`

**Interfaces:**
- Consumes: Task 2 `submittedName`.
- Produces: exported pure helpers `isProductRenamed(product) → boolean` and `buildProductDecisionMessage(product, action, reason) → string`; both senders use them.

- [x] **Step 1: Write the failing test**

```js
// server/__tests__/productDecisionMessage.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isProductRenamed,
  buildProductDecisionMessage,
} = require('../services/notification.service');

test('isProductRenamed is case-insensitive and tolerant of missing fields', () => {
  assert.equal(isProductRenamed({ name: 'Hennessy', submittedName: 'hennessy' }), false);
  assert.equal(isProductRenamed({ name: 'Hennessy', submittedName: 'Henkessy' }), true);
  assert.equal(isProductRenamed({ name: 'Hennessy' }), false);
  assert.equal(isProductRenamed({}), false);
});

test('approval message announces the rename from the submitted name', () => {
  assert.equal(
    buildProductDecisionMessage(
      { name: 'Hennessy VSOP 70cl', submittedName: 'Henkessy' },
      'approved'
    ),
    'Your product "Henkessy" was approved as "Hennessy VSOP 70cl" and is now visible on the marketplace.'
  );
});

test('approval message is unchanged when not renamed', () => {
  assert.equal(
    buildProductDecisionMessage({ name: 'Wine', submittedName: 'Wine' }, 'approved'),
    'Your product "Wine" has been approved and is now visible on the marketplace.'
  );
});

test('rejection message addresses the tenant by their submitted name', () => {
  assert.equal(
    buildProductDecisionMessage(
      { name: 'Hennessy VSOP', submittedName: 'Henkessy' },
      'rejected',
      'Fix the volume'
    ),
    'Your product "Henkessy" has been rejected. Reason: Fix the volume'
  );
  assert.equal(
    buildProductDecisionMessage({ name: 'Wine' }, 'rejected', ''),
    'Your product "Wine" has been rejected. Reason: Not specified'
  );
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/productDecisionMessage.test.js`
Expected: FAIL — `isProductRenamed` is not a function

- [x] **Step 3: Add the helpers and wire the senders**

In `server/services/notification.service.js`, add above `sendProductApprovedNotification` (line ~264):

```js
/**
 * Rename provenance (spec 2026-11-17): true when the product's final name
 * differs from what the submitting tenant typed. Case-insensitive; tolerant
 * of legacy rows without submittedName.
 */
function isProductRenamed(product) {
  const submitted = String(product?.submittedName || '').trim();
  const current = String(product?.name || '').trim();
  return !!submitted && submitted.toLowerCase() !== current.toLowerCase();
}

/**
 * Decision message shared by the approved/rejected senders. Rename-aware: the
 * tenant is addressed by the name they submitted and told the final name.
 */
function buildProductDecisionMessage(product, action, reason) {
  const current = String(product?.name || '').trim();
  const submitted = String(product?.submittedName || '').trim();
  const renamed = isProductRenamed(product);
  if (action === 'approved') {
    return renamed
      ? `Your product "${submitted}" was approved as "${current}" and is now visible on the marketplace.`
      : `Your product "${current}" has been approved and is now visible on the marketplace.`;
  }
  const label = renamed ? submitted : current;
  return `Your product "${label}" has been rejected. Reason: ${reason || 'Not specified'}`;
}
```

In `sendProductApprovedNotification`, replace the `createNotification` call (lines ~276-287):

```js
    const notification = await createNotification({
      recipients,
      type: 'product_approved',
      title: 'Product Approved',
      message: buildProductDecisionMessage(product, 'approved'),
      product: product._id,
      tenant: product.submittingTenant,
      priority: 'normal',
      actionUrl: `/sub-products`,
      actionLabel: 'View Product',
      metadata: {
        productName: product.name,
        ...(isProductRenamed(product) ? { submittedName: product.submittedName } : {}),
      },
    });
```

In `sendProductRejectedNotification`, replace the `createNotification` call (lines ~311-325):

```js
    const notification = await createNotification({
      recipients,
      type: 'product_rejected',
      title: 'Product Rejected',
      message: buildProductDecisionMessage(product, 'rejected', reason),
      product: product._id,
      tenant: product.submittingTenant,
      priority: 'normal',
      actionUrl: `/sub-products`,
      actionLabel: 'View Products',
      metadata: {
        productName: product.name,
        rejectionReason: reason,
        ...(isProductRenamed(product) ? { submittedName: product.submittedName } : {}),
      },
    });
```

At the bottom of the module, extend the export object (line ~418) with:

```js
  isProductRenamed,
  buildProductDecisionMessage,
```

- [x] **Step 4: Run tests to verify they pass and neighbours are intact**

Run: `cd server && node --test __tests__/productDecisionMessage.test.js && node --test __tests__/productDecisionNotifications.test.js`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add server/services/notification.service.js server/__tests__/productDecisionMessage.test.js
git commit -m "feat(catalogue): rename-aware product decision notifications"
```

---

### Task 9: `updateSubProduct` accepts `tenantLabel` (set + explicit null)

**Files:**
- Modify: `server/services/subproduct.service.js` (override block, after `tenantNotes` handling ~line 1720)
- Test: `server/__tests__/subproductTenantLabelUpdate.test.js`

**Interfaces:**
- Consumes: Task 2 `tenantLabel` schema path.
- Produces: `PATCH /api/subproducts/:id` with `{ tenantLabel: "..." | null }` — string sets the label (trimmed, empty string clears to null), explicit `null` is the "Use platform name" switch; absent field leaves it untouched; other tenants' listings rejected.

- [x] **Step 1: Write the failing test**

```js
// server/__tests__/subproductTenantLabelUpdate.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const SubProduct = require('../models/SubProduct');
const service = require('../services/subproduct.service');

const oid = () => new mongoose.Types.ObjectId().toString();
const tenantId = oid();
const subId = oid();
const user = { _id: 'user1' };

function mockListing(t, overrides = {}) {
  const doc = {
    _id: subId,
    tenant: tenantId,
    product: oid(),
    warehouse: null,
    totalStock: 0,
    lowStockThreshold: 10,
    metadata: {},
    save: async function () { this.__saved = true; },
    ...overrides,
  };
  t.mock.method(SubProduct, 'findOne', () => Promise.resolve(doc));
  return doc;
}

test('tenant sets their listing label', async (t) => {
  const doc = mockListing(t);
  await service.updateSubProduct(subId, { tenantLabel: '  My Gin  ' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'My Gin');
  assert.equal(doc.__saved, true);
});

test('explicit null clears the label ("Use platform name" switch)', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await service.updateSubProduct(subId, { tenantLabel: null }, tenantId, user);
  assert.equal(doc.tenantLabel, null);
});

test('empty string clears the label too', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await service.updateSubProduct(subId, { tenantLabel: '   ' }, tenantId, user);
  assert.equal(doc.tenantLabel, null);
});

test('absent field leaves the label untouched', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  // Inert update — pricing fields (costPrice etc.) would trigger real
  // Tenant/Product lookups this test does not mock.
  await service.updateSubProduct(subId, { tenantNotes: 'keep' }, tenantId, user);
  assert.equal(doc.tenantLabel, 'My Gin');
});

test('another tenant cannot relabel the listing', async (t) => {
  const doc = mockListing(t, { tenantLabel: 'My Gin' });
  await assert.rejects(
    () => service.updateSubProduct(subId, { tenantLabel: 'Hijack' }, oid(), user),
    /not found in your catalog/i
  );
  assert.equal(doc.tenantLabel, 'My Gin');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd server && node --test __tests__/subproductTenantLabelUpdate.test.js`
Expected: FAIL — `doc.tenantLabel` stays `'My Gin'` (field never applied)

- [x] **Step 3: Implement the field handling**

In `updateSubProduct`, right after the `tenantNotes` block (line ~1720):

```js
  // Listing label (spec 2026-11-17): the tenant's own display name for this
  // listing. Explicit null is the "Use platform name" switch — the label is
  // cleared and the listing follows the canonical Product.name (including
  // future admin renames). Empty string normalises to null. Absent = untouched.
  if (data.tenantLabel !== undefined) {
    if (data.tenantLabel === null) {
      subProduct.tenantLabel = null;
    } else if (typeof data.tenantLabel === 'string') {
      const trimmed = data.tenantLabel.trim();
      if (trimmed.length > 200) {
        throw new ValidationError('Listing label cannot exceed 200 characters');
      }
      subProduct.tenantLabel = trimmed || null;
    }
  }
```

(`ValidationError` is already imported at the top of this service.)

- [x] **Step 4: Run tests to verify they pass**

Run: `cd server && node --test __tests__/subproductTenantLabelUpdate.test.js && node --test __tests__/subproductTenantLabel.test.js`
Expected: PASS (5 + 2)

- [x] **Step 5: Commit**

```bash
git add server/services/subproduct.service.js server/__tests__/subproductTenantLabelUpdate.test.js
git commit -m "feat(catalogue): tenant listing label set/clear via subproduct update"
```

---

Task 9 execution evidence (2026-11-21): update tests RED (4 failures: ignored set/null/empty and missing length rejection) → GREEN 6/6; creation neighbour GREEN 2/2. Ruling: query-aware findOne mock models cross-tenant miss, and populated refetch mock matches the real service chain; the plan's unconditional mock would incorrectly return another tenant's listing. Added the planned 200-character rejection regression. Service changes intentionally uncommitted per execution addendum. Full-suite verification runs at Task 14.

### Task 10: Client plumbing — types, validator, transformer

**Files:**
- Modify: `client/apps/admin/src/services/subproduct.service.ts` (add `tenantLabel` to `SubProductData`, after `tenantNotes?: string;` line ~81)
- Modify: `client/apps/admin/src/services/product.service.ts` (`PendingProductDTO`, after `submissionSource?: string;` line ~38)
- Modify: `client/apps/admin/src/utils/transformers/subProduct.transformer.ts` (form-data type ~line 98, server→form mapping ~line 334, form→payload mapping ~line 574)
- Modify: `client/apps/admin/src/validators/sub-product.schema.ts` (after `tenantNotes` line ~214)
- Modify: `client/apps/admin/src/utils/format-zod-errors.ts` (after `tenantNotes: 'Tenant Notes',` line ~153)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/form-utils.ts` (after `tenantNotes: '' as const,` line ~112)

**Interfaces:**
- Consumes: Task 9 API contract (`tenantLabel: string | null`).
- Produces: `tenantLabel?: string | null` on `SubProductData` / `SubProductListItem` (added in Task 11) / form data; `submittedName?: string | null` on `PendingProductDTO` (used by Task 13). The form→payload mapping normalises `'' → null` so a blank field always CLEARS the label server-side.

- [x] **Step 1: Make the edits**

`client/apps/admin/src/services/subproduct.service.ts` — after `tenantNotes?: string;` (line ~81):

```ts
  /** The tenant's own display label for this listing; null follows Product.name. */
  tenantLabel?: string | null;
```

`client/apps/admin/src/services/product.service.ts` — inside `PendingProductDTO`, after `submissionSource?: string;`:

```ts
  /** Name the tenant originally submitted; set by the rename-provenance rollout. */
  submittedName?: string | null;
```

`client/apps/admin/src/utils/transformers/subProduct.transformer.ts` — three spots:

1. Form-data type, after `tenantNotes?: string;` (line ~98):

```ts
  tenantLabel?: string | null;
```

2. Server→form mapping, after `tenantNotes: sp.tenantNotes || '',` (line ~334) — **note `?? null`, not `|| ''`: an absent label must stay null, not become an empty string:**

```ts
    tenantLabel: sp.tenantLabel ?? null,
```

3. Form→payload mapping, after `tenantNotes: sp.tenantNotes || '',` (line ~574) — blank input clears server-side:

```ts
      tenantLabel: (sp.tenantLabel || '').trim() || null,
```

`client/apps/admin/src/validators/sub-product.schema.ts` — after `tenantNotes: z.string().max(1000).optional(),` (line ~214):

```ts
  tenantLabel: z.string().max(200).nullable().optional(),
```

`client/apps/admin/src/utils/format-zod-errors.ts` — after `tenantNotes: 'Tenant Notes',` (line ~153):

```ts
    tenantLabel: 'Listing Label',
```

`client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/form-utils.ts` — after `tenantNotes: '' as const,` (line ~112):

```ts
  tenantLabel: '' as const,
```

- [x] **Step 2: Typecheck**

Run: `cd client/apps/admin && npx tsc --noEmit 2>&1 | head -20`
Expected: no new errors mentioning `tenantLabel` or `submittedName` (pre-existing repo errors, if any, are out of scope)

- [x] **Step 3: Commit**

```bash
git add client/apps/admin/src/services/subproduct.service.ts client/apps/admin/src/services/product.service.ts client/apps/admin/src/utils/transformers/subProduct.transformer.ts client/apps/admin/src/validators/sub-product.schema.ts client/apps/admin/src/utils/format-zod-errors.ts client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/form-utils.ts
git commit -m "feat(catalogue): thread tenantLabel + submittedName through admin app types"
```

---

### Task 11: Tenant list surfaces — display label, platform-name note, "Use platform name"

**Files:**
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/filtering.ts` (`SubProductListItem` type line ~28; `matchesSearchQuery` line ~274; sort comparator ~line 574)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/columns.tsx` (product cell lines ~285-341)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/table.tsx` (meta block ~line 458; CSV export ~line 552)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.tsx` (name ~line 163)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCardCompact.tsx` (name ~line 73)
- Test: extend `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.test.tsx`; extend `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/filtering.test.ts`

**Interfaces:**
- Consumes: Task 9 API + Task 10 types (`tenantLabel` on list items; `subproductService.updateSubProduct(id, { tenantLabel: null }, token)`).
- Produces: display rule `tenantLabel?.trim() || product?.name` everywhere in the tenant list; the platform name is shown as a secondary note whenever the label differs from it; the table meta exposes `handleUsePlatformName(row)`.

- [x] **Step 1: Write the failing component test** (append to `ProductGridCard.test.tsx`)

```tsx
// File-scope test (the file's existing `for (const Card of [...])` loop is
// scoped, so this test declares its own loop over both card variants).
it('shows the tenant label with the platform name note when they differ', () => {
  const labelledProduct = {
    ...product,
    tenantLabel: 'Henkessy',
    product: { ...product.product, name: 'Hennessy VSOP 70cl' },
  };
  for (const Card of [ProductGridCard, ProductGridCardCompact]) {
    const labelled = render(
      <Card product={labelledProduct} isSelected={false} onSelect={vi.fn()} />
    );
    expect(screen.getByText('Henkessy')).toBeTruthy();
    expect(screen.getByText(/Platform name: Hennessy VSOP 70cl/)).toBeTruthy();
    labelled.unmount();

    // Same name → no redundant platform-name note.
    const same = render(
      <Card
        product={{ ...product, tenantLabel: 'Beverage' }}
        isSelected={false}
        onSelect={vi.fn()}
      />
    );
    expect(screen.queryByText(/Platform name:/)).toBeNull();
    same.unmount();

    // No label → plain product name, no note.
    const plain = render(<Card product={product} isSelected={false} onSelect={vi.fn()} />);
    expect(screen.getByText('Beverage')).toBeTruthy();
    plain.unmount();
  }
});
```

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.test.tsx`
Expected: FAIL — `Henkessy` not found (component still renders `product.product?.name`)

- [x] **Step 2: Add `tenantLabel` to the list item type and search**

In `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/filtering.ts`:

1. In `SubProductListItem`, after `descriptionOverride?: string;` (line ~62):

```ts
  /** Tenant's own label; null/absent follows product.name (spec 2026-11-17). */
  tenantLabel?: string | null;
```

2. In `matchesSearchQuery`, extend the returned expression:

```ts
function matchesSearchQuery(p: SubProductListItem, query: string): boolean {
  const q = query.toLowerCase();
  return (
    !!p.sku?.toLowerCase().includes(q) ||
    !!p.product?.name?.toLowerCase().includes(q) ||
    !!p.tenantLabel?.toLowerCase().includes(q) ||
    !!p.product?.type?.toLowerCase().includes(q) ||
    !!p.product?.brand?.name?.toLowerCase().includes(q) ||
    !!p.product?.category?.name?.toLowerCase().includes(q)
  );
}
```

3. In the sort comparator (~line 574), sort by the display label:

```ts
    (displayLabel(a) || '').localeCompare(displayLabel(b) || '');
```

with the helper placed near `matchesSearchQuery`:

```ts
/** Display rule (spec 2026-11-17): the tenant label wins; product.name is the fallback. */
export function displayLabel(p: Pick<SubProductListItem, 'tenantLabel' | 'product'>): string {
  return p.tenantLabel?.trim() || p.product?.name || '';
}
```

(If the existing comparator uses `p.product?.name || ''` inline at line ~574, replace exactly that expression — keep the sort's surrounding signature untouched.)

- [x] **Step 3: Update the grid cards**

In `ProductGridCard.tsx`, replace the name block (line ~161-164):

```tsx
        {/* Name — tenant's label wins; platform name as a secondary note (spec 2026-11-17) */}
        <p className="line-clamp-2 text-sm font-semibold leading-tight text-gray-900">
          {displayLabel(product) || 'Unknown Product'}
        </p>
        {product.tenantLabel?.trim() &&
          product.product?.name &&
          product.tenantLabel.trim().toLowerCase() !== product.product.name.toLowerCase() && (
            <p className="text-[10px] leading-none text-gray-400">
              Platform name: {product.product.name}
            </p>
          )}
```

with the import added at the top of the file:

```tsx
import { displayLabel } from '../filtering';
```

In `ProductGridCardCompact.tsx`, replace the name line (~72-74) the same way:

```tsx
        <p className="truncate text-xs font-semibold leading-tight text-gray-900">
          {displayLabel(product) || 'Unknown'}
        </p>
        {product.tenantLabel?.trim() &&
          product.product?.name &&
          product.tenantLabel.trim().toLowerCase() !== product.product.name.toLowerCase() && (
            <p className="truncate text-[10px] leading-none text-gray-400">
              Platform name: {product.product.name}
            </p>
          )}
```

with `import { displayLabel } from '../filtering';` at the top.

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/sub-product/sub-product-list/components/ProductGridCard.test.tsx`
Expected: PASS

- [x] **Step 4: Write the failing search + display-label tests** (append to `filtering.test.ts`)

The file already imports `filterSubProducts`, `sortSubProducts`, and defines an `item(overrides)` factory plus a local `filter(items, input)` helper (`filterSubProducts(items, { ...NO_FILTERS, ...input })`). Add `displayLabel` to the import list from `./filtering` (Step 2 exports it), then append:

```ts
describe('tenant label (spec 2026-11-17)', () => {
  it('display label prefers tenantLabel and falls back to product name', () => {
    expect(displayLabel(item({ tenantLabel: 'Henkessy' }))).toBe('Henkessy');
    expect(displayLabel(item({ tenantLabel: null }))).toBe(item().product!.name);
    expect(displayLabel(item({ tenantLabel: '   ' }))).toBe(item().product!.name);
  });

  it('search matches the tenant label as well as the product name', () => {
    const sp = item({ tenantLabel: 'Henkessy', product: { _id: 'p1', name: 'Hennessy VSOP', slug: 'p' } });
    expect(filter([sp], { searchQuery: 'henkessy' }).map((p) => p._id)).toEqual([sp._id]);
    expect(filter([sp], { searchQuery: 'hennessy' }).map((p) => p._id)).toEqual([sp._id]);
    expect(filter([sp], { searchQuery: 'zzz' })).toEqual([]);
  });

  it('name sort uses the display label', () => {
    const a = item({ tenantLabel: 'Aaa', product: { _id: 'p1', name: 'Zzz', slug: 'p1' } });
    const b = item({ product: { _id: 'p2', name: 'Bbb', slug: 'p2' } });
    expect(sortSubProducts([a, b], 'name_asc').map((p) => p._id)).toEqual([a._id, b._id]);
  });
});
```

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/sub-product/sub-product-list/filtering.test.ts`
Expected: FAIL first (label not searched / not sorted by label yet) → after Step 2's edits, PASS. Keep the red step honest: run before applying Step 2.

- [x] **Step 5: Update the table name cell + CSV + meta action**

In `client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list/columns.tsx`, replace the name `<Text>` block (lines ~313-321):

```tsx
          <div className="min-w-0 flex-1">
            <Text className="whitespace-normal text-sm font-semibold leading-snug text-gray-800">
              {displayLabel(row.original) || 'Unknown'}
            </Text>
            {row.original.tenantLabel?.trim() &&
              product?.name &&
              row.original.tenantLabel.trim().toLowerCase() !== product.name.toLowerCase() && (
                <Text className="truncate text-[11px] text-gray-400">
                  Platform name: {product.name}
                </Text>
              )}
            {product?.brand?.name && (
              <Text className="truncate text-[11px] text-gray-400">
                {product.brand.name}
              </Text>
            )}
```

with `import { displayLabel } from './filtering';` added to the file's imports. Below the platform-name `<Text>`, add the switch affordance (still inside the same `min-w-0 flex-1` div, after the brand text):

```tsx
            {row.original.tenantLabel?.trim() &&
              product?.name &&
              row.original.tenantLabel.trim().toLowerCase() !== product.name.toLowerCase() && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    void table.options.meta?.handleUsePlatformName?.(row.original);
                  }}
                  className="mt-0.5 w-fit rounded-md border border-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 transition-colors hover:border-gray-300 hover:text-gray-700"
                >
                  Use platform name
                </button>
              )}
```

The cell function signature must expose the table: change `cell: ({ row }) => {` to `cell: ({ row, table }) => {` for the product column.

In `table.tsx`, extend the meta object (after `handleDeleteRow`, ~line 470):

```ts
        handleUsePlatformName: async (row: SubProductListItem) => {
          if (!session?.user?.token) return;
          try {
            await subproductService.updateSubProduct(
              row._id || row.id,
              { tenantLabel: null },
              session.user.token
            );
            refresh();
            toast.success('Now following the platform name');
          } catch (err: any) {
            toast.error(err.message || 'Failed to update');
          }
        },
```

and the CSV export field (line ~552):

```ts
      Product: sp.tenantLabel?.trim() || sp.product?.name || 'N/A',
```

- [x] **Step 6: Run the list test suite**

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/sub-product/sub-product-list`
Expected: PASS (including the pre-existing `table.test.tsx` — if the meta type is declared as an interface, extend it with `handleUsePlatformName?: (row: SubProductListItem) => Promise<void>;`)

- [x] **Step 7: Commit**

```bash
git add client/apps/admin/src/app/shared/ecommerce/sub-product/sub-product-list
git commit -m "feat(catalogue): tenant list shows label + platform name with switch action"
```

---

**Execution evidence (2026-11-21):** Initial card/filter RED: 4 failed, 50 passed; card could not find Henkessy, displayLabel missing, tenant-label search empty, name ordering canonical. Initial list GREEN: 7 files / 63 tests passed. Final list GREEN after the chip fix: 7 files / 64 tests passed; commit `b78d638d` contains exactly the seven allowlisted files. Additional product-chip RED: 1 failed, 43 passed (tenant label disappears after Enter).

**Task 11 Ruling:** Run Step 4's filtering tests before Step 2 as its own red-order instruction requires; use literal expected product names and distinct row IDs rather than the plan's changing factory output. This keeps the assertions independent and the RED evidence honest.

**Task 11 Ruling:** Product search chips must also match tenantLabel because Enter converts free text into a product chip. Extend the same pure predicate and add a RED→GREEN regression; otherwise the visible result disappears after committing a label search. Cost if wrong: product chips match the listing's tenant name as well as the canonical name, which is the approved search contract.

**Task 11 projection integration fix (2026-11-21):** The real dashboard requests `view: 'list'`; its positive field projection excluded `tenantLabel`, so the saved label never reached the list UI. A temporary real-service test simulated Mongoose positive projection and proved RED (`undefined` versus `Henkessy`), then GREEN after adding `tenantLabel` alongside `SUBPRODUCT_LIST_FIELDS` in the protected service query. Combined projection + read-speed + creation/update label tests passed 12/12. Only `server/services/subproduct.service.js` changed and remains uncommitted; the shared field helper was untouched. Temporary regression retained at `/tmp/drinksharbour-label-verification/subproductTenantLabelProjection.temporary.test.js`, removed from the repository to comply with the exact commit allowlist. Logs: `task11-projection-red.log`, `task11-projection-green.log` in the same temporary verification directory.

**Task 11 Ruling:** Extend the list query's selection in the already-protected service rather than modifying the unallowlisted projection helper. The intended label must survive the API's lightweight dashboard response. Cost if wrong: one optional string is added to the existing private list response, with no tenant-scope or public-response change.

---

### Task 12: Details page + tenant-overrides editor

**Files:**
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/product-details.tsx` (viewModel `name` line ~211)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/product-details-summary.tsx` (title block ~line 74)
- Modify: `client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/tenant-overrides.tsx` (new "Listing label" field)

**Interfaces:**
- Consumes: Task 10 types (`tenantLabel` on form data; transformer round-trip).
- Produces: details header shows the display label + platform name; the create-edit form's Tenant Overrides panel gains an editable "Listing label" field whose empty value clears the label (server normalises `'' → null`).

- [x] **Step 1: Details viewModel + summary**

In `product-details.tsx`, change the viewModel name (line ~211):

```tsx
    name: subProduct.tenantLabel?.trim() || product.name || 'Sub-product',
```

In `product-details-summary.tsx`, replace the title block (lines ~74-76):

```tsx
      <div className="border-b border-muted pb-4">
        <Title as="h2" className="mb-2.5 text-lg font-semibold">
          {showActions ? product.name : 'Listing overview'}
        </Title>
```

with:

```tsx
      <div className="border-b border-muted pb-4">
        <Title as="h2" className="mb-2.5 text-lg font-semibold">
          {showActions ? product.name : 'Listing overview'}
        </Title>
        {product.tenantLabel?.trim() && product.platformName &&
          product.tenantLabel.trim().toLowerCase() !== product.platformName.toLowerCase() && (
            <Text className="mb-2 block text-xs text-gray-500">
              Platform name: {product.platformName}
            </Text>
          )}
```

and extend the `ListingSummary` interface — it is defined in `client/apps/admin/src/app/shared/ecommerce/sub-product/product-details-summary.tsx` (line ~23) and imported by `product-details.tsx` — with two fields:

```ts
  tenantLabel?: string | null;
  platformName?: string;
```

and populate them in the viewModel in `product-details.tsx` (next to `name:`):

```tsx
    tenantLabel: subProduct.tenantLabel ?? null,
    platformName: product.name,
```

- [x] **Step 2: Tenant Overrides field**

In `create-edit/tenant-overrides.tsx`, the panel already maps override fields with active/clear state (`handleClearOverride` line ~99). Add a listing-label section directly above the description override block in the render tree:

```tsx
      <motion.div variants={fieldStaggerVariants}>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <Text className="text-sm font-semibold">Listing label (your name for this product)</Text>
          <Text className="mt-1 text-xs text-gray-500">
            Shown in your catalog and POS. Leave empty to follow the platform&apos;s
            product name — including any future platform renames.
          </Text>
          <input
            type="text"
            maxLength={200}
            value={watch?.('subProductData.tenantLabel') || ''}
            onChange={(event) => setValue('subProductData.tenantLabel', event.target.value)}
            placeholder={watch?.('product.name') || watch?.('newProductData.name') || 'Platform product name'}
            className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-gray-400 focus:outline-none"
          />
          {watch?.('product.name') && (
            <button
              type="button"
              onClick={() => setValue('subProductData.tenantLabel', '')}
              className="mt-2 text-xs font-medium text-gray-500 underline hover:text-gray-700"
            >
              Use platform name
            </button>
          )}
        </div>
      </motion.div>
```

Match the file's existing `setValue`/`watch` prop names — read the component's props (it receives `register`/`setValue`/`watch` from the parent form; reuse exactly what neighbouring override fields use).

- [x] **Step 3: Verify**

Run: `cd client/apps/admin && npx tsc --noEmit 2>&1 | head -20`
Expected: no new `tenantLabel`/`ListingSummary` errors.

Also run the touched neighbours: `npx vitest run src/app/shared/ecommerce/catalog-form-effects.test.tsx`
Expected: PASS (unchanged behaviour).

- [x] **Step 4: Commit**

```bash
git add client/apps/admin/src/app/shared/ecommerce/sub-product/product-details.tsx client/apps/admin/src/app/shared/ecommerce/sub-product/product-details-summary.tsx client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/tenant-overrides.tsx
git commit -m "feat(catalogue): listing label in details header + tenant overrides editor"
```

---


**Task 12 execution evidence (2026-11-21):** Temporary behavior test RED 4/4 failures (missing canonical provenance and label editor), then GREEN 13/13 (4 behavior + 6 existing summary + 3 catalog-form-effects). A new-product-mode regression was also observed RED 1/4 then GREEN 4/4. Installed TypeScript 5.9.3 compiler `./node_modules/.bin/tsc --noEmit` exited 0 with no output. Logs and temporary test preserved under `/tmp/drinksharbour-label-verification/task12-*`; temporary repo test removed before commit.

**Task 12 Ruling:** The planned tenant-overrides panel is not mounted by the current form; adding the field there alone would leave it unreachable. Exported focused `TenantListingLabel` from the allowed panel file and mounted it under the live Product step via a minimal `create-edit/index.tsx` edit. The caller file is outside the task commit allowlist and therefore remains **uncommitted**, requiring review/commit with the protected shared files. Cost if omitted: the editor field will not appear. Actual names come from the caller's `linkedProductName` or `subProductData.newProductData.name`, rather than the plan's nonexistent root form paths. Field updates mark dirty/validate so existing navigation protection and autosave see them. In new-product mode the typed product name still initializes creation provenance; no SKU/pricing/public-name behavior changed.

**Task 12 commit:** `441605a6` — exactly three allowlisted production files, 62 insertions / 3 deletions. `client/apps/admin/src/app/shared/ecommerce/sub-product/create-edit/index.tsx` remains uncommitted by policy.

**Task 12 review fix (2026-11-21):** Important: creation derives `tenantLabel` from the submitted name and does not apply the update-only editor value. Restricted the live caller to `isEditMode`, preserving Task 3 creation behavior. Temporary integration tests mounted the actual `CreateEditSubProduct` form with real RHF and label editor, stubbing only heavy child panels/services: RED 1 failed / 1 passed (creation wrongly showed the field); after the gate GREEN 11/11 across 2 integration, 3 catalog-form-effects and 6 summary tests. Logs `task12-review-red.log` and `task12-review-green.log`; temporary test preserved as `/tmp/drinksharbour-label-verification/task12-review-behavior.test.tsx` and removed from the repo. Only the protected uncommitted caller changed; no additional commit. Ruling: label editing is available after listing creation because the approved creation contract auto-fills its submission label. Cost if wrong: a tenant must create then edit to choose a different label.

### Task 13: Pending queue shows "Submitted as"

**Files:**
- Modify: `client/apps/admin/src/app/shared/ecommerce/product/pending-queue/columns.tsx` (product cell lines ~76-95)
- Test: extend `client/apps/admin/src/app/shared/ecommerce/product/pending-queue/pending-queue.test.tsx`

**Interfaces:**
- Consumes: Task 10 `PendingProductDTO.submittedName`.
- Produces: when `submittedName` differs from `name`, the queue row shows *"Submitted as: {submittedName}"* under the product name.

- [x] **Step 1: Write the failing test** (append to `pending-queue.test.tsx`)

```tsx
it('shows the submitted name when the admin renamed the product during review', async () => {
  vi.mocked(productService.getPendingProducts).mockResolvedValue(
    pageOf([{ ...privateRow, name: 'Hennessy VSOP 70cl', submittedName: 'Henkessy' }])
  );
  render(<PendingQueueView />);
  await screen.findByText('Hennessy VSOP 70cl');
  expect(screen.getByText('Submitted as: Henkessy')).toBeTruthy();
});
```

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/product/pending-queue/pending-queue.test.tsx`
Expected: FAIL — text not rendered

- [x] **Step 2: Render the note**

In `pending-queue/columns.tsx`, extend the product cell's inner `min-w-0` div (after the type `<Text>`, line ~91):

```tsx
            {product.submittedName &&
              product.name &&
              product.submittedName.trim().toLowerCase() !== product.name.toLowerCase() && (
                <Text className="text-xs text-gray-500">
                  Submitted as: {product.submittedName}
                </Text>
              )}
```

- [x] **Step 3: Run the test suite**

Run: `cd client/apps/admin && npx vitest run src/app/shared/ecommerce/product/pending-queue`
Expected: PASS (new test + all existing queue tests)

- [x] **Step 4: Commit**

```bash
git add client/apps/admin/src/app/shared/ecommerce/product/pending-queue
git commit -m "feat(catalogue): pending queue shows the tenant-submitted product name"
```

---

Task 13 execution evidence (2026-11-21): pending queue RED: 1 failed / 13 passed
(missing `Submitted as: Henkessy`); GREEN: `npx vitest run
src/app/shared/ecommerce/product/pending-queue` → 14/14 passed, exit 0.
Logs: `/tmp/drinksharbour-label-verification/task13-red.log`, `task13-green.log`.
Ruling: compare nonempty trimmed submitted/canonical names case-insensitively —
whitespace-only provenance is empty and must not render an empty note; no behavior
change for ordinary canonical names. Added missing/null/empty/whitespace/same-name
coverage. Cost if wrong: a whitespace-only submission loses an otherwise empty note.
Full suites remain Task 14. Only the two exact allowlisted paths are committed.

### Task 14: Full verification + session docs

**Files:**
- Modify: `docs/superpowers/specs/RESUME-2026-11-17-subproduct-tenant-label.md` (create; per AGENTS.md definition-of-done)
- Modify: project memory entry for the rename/label contract

**Interfaces:**
- Consumes: Tasks 1-13.
- Produces: green suites + a cold-reader resume doc.

- [x] **Step 1: Run the full server suite**

Run: `cd server && node --test '__tests__/*.test.js'`
Expected: PASS — all files, including the new `nameAliases`, `productNameProvenance.model`, `subproductTenantLabel`, `subproductCatalogueAlias`, `subproductTenantLabelUpdate`, `productRenameAliases`, `productRenameAudit`, `productDecisionMessage` files and the updated `subproductCatalogueLink`.

- [x] **Step 2: Run the full client test suite**

Run: `cd client/apps/admin && npx vitest run 2>&1 | tail -20`
Expected: PASS — including the extended `ProductGridCard`, `filtering`, `pending-queue` tests.

- [x] **Step 3: Typecheck**

Run: `cd client/apps/admin && npx tsc --noEmit 2>&1 | tail -20`
Expected: no errors introduced by this change set.

- [x] **Step 4: Write the resume doc + memory entry**

Create `docs/superpowers/specs/RESUME-2026-11-17-subproduct-tenant-label.md` summarising: what shipped (tenantLabel override + clear-to-follow switch, submittedName/nameAliases chain, two-step guard, PRODUCT_RENAME audit, rename-aware notifications), the exact files, the display rule (`tenantLabel?.trim() || product?.name`), and the test commands. Add a project-memory note that `SubProduct.tenantLabel` is tenant-owned (admins never write it) and that `Product.nameAliases` is append-only and matched by the link-by-name guard.

- [x] **Step 5: Commit**

```bash
git add -f docs/superpowers/specs/RESUME-2026-11-17-subproduct-tenant-label.md
git add docs/memory
git commit -m "docs: resume notes for tenant label + rename alias rollout"
```

- Task 10 Ruling (2026-11-21): the transformer line references reverse server→form and form→payload. Applied by function semantics: `transformBackendToForm` uses `sp.tenantLabel ?? null`; `transformFormData` trims and normalises blank to null. This preserves the approved nullable override contract; following the reversed locations would send unnormalised blank labels.

- Task 10 verification (2026-11-21): installed admin `./node_modules/.bin/tsc --noEmit` finished exit 0 with no output (parent session 13064, `/tmp/drinksharbour-label-verification/types-local-baseline.log`); schema neighbour `npx vitest run src/validators/sub-product.schema.test.ts` passed 3/3. Exact task uses edits→typecheck (no RED test step). Duplicate compiler checks were cancelled with exit 130 to avoid contention; initial npx baseline attempted a registry lookup and failed ENOTFOUND, so the installed compiler was used. Transformer remains uncommitted.

- Task 10 commit: `68ec7477` (five allowlisted files, 7 inserted lines); protected transformer edited only.

- Task 10 review integration fix (2026-11-21): pending queue runtime Zod parser stripped `submittedName` despite its DTO interface. Added nullable/optional schema path AND transform mapping in the allowlisted `services/product.service.ts`. Temporary real-service response tests proved RED (2 failed, 2 passed: string/null lost), then GREEN (4/4; combined existing service tests 20/20). The listing reader preserves `tenantLabel` without a stripping parser (verified by the fourth test), so no SubProduct service fix was required. Temporary test retained at `/tmp/drinksharbour-label-verification/task10-provenance.temporary.test.ts` and removed from repo to obey the exact commit allowlist.

- Task 10 parser integration fix commit: `7acc95a1` (only `client/apps/admin/src/services/product.service.ts`, two inserted lines).

- Task 14 continuation (2026-11-21): implementer hit its usage limit after the pinned Node 22 server run. Parent resumed directly. Final server exit 1: 5,349 tests, 4,969 pass, 92 missing disposable Mongo URI failures, 288 skip; all failure blocks checked. Pinned Node 22 full admin run is in progress; compiler/docs commit remain pending. No failure is hidden as a pass.

- Task 14 full admin verification: pinned Node 22.23.1, `PATH=/usr/local/bin:$PATH npx vitest run`, exit 0, 608 files / 4,118 tests passed (460.20s). Full output `/tmp/drinksharbour-label-verification/task14-client.log`; exact exit file `.exit`. Compiler check now running under the same pinned runtime.

- Task 14 final verification: installed TypeScript under pinned Node 22.23.1 exited 0 with no errors (`PATH=/usr/local/bin:$PATH ./node_modules/.bin/tsc --noEmit`). The npx wrapper had an ENOTFOUND registry lookup, retained as diagnostic. Full admin 608/608 files and 4,118/4,118 tests pass. Full server 4,969 pass, 92 fixture-URI failures matching baseline, 288 skip. Resume includes every server failure and the exact remaining inventory; only resume/new memory will be committed.

- Task 14 documentation commit: `886572ad`, exactly the force-added resume and NEW tenant-label memory file, 552 inserted lines. Full cached-index check and `git commit --only -- <two exact paths>` preserved concurrent user work. Updated plan remains uncommitted by policy; final fresh documentation review requested.

- Task 14 final review: fresh reviewer PASS for `886572ad`; logs/exit codes, all 92 baseline fixture failures, contracts and four shared implementation paths verified. Documentation-only follow-up `6095a85b` dates the concurrent inventory snapshot and includes later additions. All Task 14 steps complete; plan intentionally uncommitted.
