'use strict';
/**
 * Set Wyn City's own listing names (SubProduct.tenantLabel) from their Odoo
 * product export (columns: Name, Barcode), matched by the barcode of each SIZE.
 * Agreed rules (2026-12-19): rows without a barcode are skipped; a name belongs
 * to the whole listing, so size endings ("75cl", "1L", "x6") are stripped and
 * one shared name is proposed per listing; differing names, low name-match
 * scores (< 40, server/utils/nameSimilarity.js) and ambiguous barcodes are
 * listed for the owner to decide, never guessed. Product.name is never touched.
 *
 * Dry run (read-only; writes the report + CSV under docs/reports/):
 *   node -r dotenv/config scripts/set-wyncity-tenant-labels.js --file "<export.xlsx>"
 * Apply (only after the owner approved the report in chat):
 *   node -r dotenv/config scripts/set-wyncity-tenant-labels.js --apply --approved "<reviewed.csv>"
 *   Writes only CSV rows with apply=yes. Each write re-checks tenant + product
 *   (a listing relinked since the dry run is skipped) and gets an AuditLog row.
 *
 * server/.env MONGODB_URI is the LIVE production database.
 */
const fs = require('node:fs');
const path = require('node:path');

// ── Pure logic (tested in __tests__/setWyncityTenantLabels.test.js) ─────────

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const UNIT = String.raw`(?:ml|cl|ltrs?|lt|litres?|liters?|l|oz)\.?`;
const SIZE_TAILS = [
  new RegExp(String.raw`\d+\s*x\s*${NUM}\s*${UNIT}$`, 'i'),       // 6x33cl
  new RegExp(String.raw`${NUM}\s*${UNIT}$`, 'i'),                  // 75cl, Drink75cl, 1 litre
  /(?:^|\s)x\s*(?:[2-9]|\d{2,})$/i,                                 // x6, X 20 (never "X1")
  /(?:^|\s)\d+\s*x$/i,                                              // 6x
  /(?:^|\s)\d+\s*(?:pack|pk|pcs)$/i,                                // 6 pack
  /(?:^|\s)pack\s+of\s+\d+$/i,                                      // pack of 12
];
const CONTAINER_TAIL = /(?:^|\s)(?:cans?|bottles?|btl|pet)$/i;
const TRAILING_SEPARATORS = /[\s\-–—,/(\[]+$/;

function stripOneSize(s) {
  for (const re of SIZE_TAILS) {
    const m = s.match(re);
    if (!m) continue;
    let rest = s.slice(0, m.index).replace(TRAILING_SEPARATORS, '');
    // A container word right before the size goes with it ("Stout bottle 32.5cl").
    const c = rest.match(CONTAINER_TAIL);
    if (c && c.index > 0) rest = rest.slice(0, c.index).replace(TRAILING_SEPARATORS, '');
    return rest;
  }
  return null;
}

/** "Nederburg - 75cl" → "Nederburg". Returns the trimmed name when nothing to strip. */
function stripSizeEnding(name) {
  const original = String(name ?? '').trim();
  let s = original;
  let changed = false;
  for (;;) {
    const t = s.replace(/[\s)\]]+$/, '');
    // A container word only goes when a size sits right before it ("35cl Can").
    const c = t.match(CONTAINER_TAIL);
    if (c) {
      const before = t.slice(0, c.index).replace(TRAILING_SEPARATORS, '');
      const stripped = stripOneSize(before);
      if (stripped !== null) { s = stripped; changed = true; continue; }
    }
    const stripped = stripOneSize(t);
    if (stripped === null) break;
    s = stripped;
    changed = true;
  }
  s = s.replace(TRAILING_SEPARATORS, '').trim();
  return changed && s ? s : original;
}

function normaliseBarcode(v) {
  if (v === null || v === undefined) return '';
  let s = String(v).replace(/\s+/g, '');
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) s = BigInt(Math.round(Number(s))).toString();
  return s;
}

const nameKey = (s) => String(s ?? '').toLowerCase().replace(/[\s\-–—]+/g, ' ').trim();
const sameName = (a, b) => nameKey(a) === nameKey(b);
const capitals = (s) => (s.match(/[A-Z]/g) || []).length;

/** rows: [{ listingId, name, barcode, ... }] → Map(listingId → { rows, names, proposed, conflict }) */
function groupByListing(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.listingId)) groups.set(row.listingId, { rows: [], variants: new Map() });
    const g = groups.get(row.listingId);
    const stripped = stripSizeEnding(row.name);
    g.rows.push({ ...row, stripped });
    const k = nameKey(stripped);
    const best = g.variants.get(k);
    // Case-only variants are one name; keep the better-capitalised spelling.
    if (!best || capitals(stripped) > capitals(best)) g.variants.set(k, stripped);
  }
  for (const g of groups.values()) {
    g.names = [...g.variants.values()];
    g.conflict = g.names.length > 1;
    g.proposed = g.conflict ? null : g.names[0];
    delete g.variants;
  }
  return groups;
}

// ── CSV helpers ─────────────────────────────────────────────────────────────

const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function parseCsv(text) {
  const out = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); out.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const [header, ...rest] = out.filter((r) => r.some((c) => c !== ''));
  return rest.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

// ── Database work ───────────────────────────────────────────────────────────

const BORDERLINE_BELOW = 60;
const REPORT_DIR = path.resolve(__dirname, '../../docs/reports');
const TODAY = new Date().toISOString().slice(0, 10);
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
};
const key = (v) => (v ? String(v) : '');

async function connect() {
  const mongoose = require('mongoose');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  const tenant = await db.collection('tenants').findOne({ slug: 'wyncity' });
  if (!tenant || tenant.name !== 'Wyn City') throw new Error('Wyn City tenant (slug wyncity) not found');
  return { mongoose, db, tenant };
}

function readExport(file) {
  const XLSX = require('xlsx');
  const wb = XLSX.readFile(file);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  const [header, ...data] = rows;
  const ni = header.findIndex((h) => /^name$/i.test(String(h).trim()));
  const bi = header.findIndex((h) => /^barcode$/i.test(String(h).trim()));
  if (ni < 0 || bi < 0) throw new Error('Export needs "Name" and "Barcode" columns');
  return data
    .map((r, i) => ({ line: i + 2, name: String(r[ni] ?? '').trim(), barcode: normaliseBarcode(r[bi]) }))
    .filter((r) => r.name || r.barcode);
}

async function dryRun(file) {
  const { nameMatchScore, MIN_TENANT_LABEL_SCORE } = require('../utils/nameSimilarity');
  const all = readExport(file);
  const withCode = all.filter((r) => r.barcode);
  const noCode = all.filter((r) => !r.barcode);
  const { mongoose, db, tenant } = await connect();
  try {
    const scope = { tenant: tenant._id };
    const listings = await db.collection('subproducts').find(scope)
      .project({ product: 1, tenantLabel: 1, tenantLabelProduct: 1, status: 1, sku: 1 }).toArray();
    const listingById = new Map(listings.map((l) => [key(l._id), l]));
    const sizes = await db.collection('sizes').find(scope)
      .project({ subproduct: 1, size: 1, barcode: 1, gtin: 1, upc: 1, ean: 1 }).toArray();

    // code → sizes; also a leading-zero-free index (UPC-A 12 vs EAN-13 "0…").
    const exact = new Map(), unpadded = new Map();
    const add = (m, k, v) => { if (!k) return; if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(v)) m.get(k).push(v); };
    for (const s of sizes) {
      if (!listingById.has(key(s.subproduct))) continue; // size of another tenant's / deleted listing
      for (const f of ['barcode', 'gtin', 'upc', 'ean']) {
        const c = normaliseBarcode(s[f]);
        add(exact, c, s);
        add(unpadded, c.replace(/^0+/, ''), s);
      }
    }

    const matched = [], none = [], ambiguous = [];
    const productLevel = [];
    for (const r of withCode) {
      let hits = exact.get(r.barcode) || [];
      let how = 'size barcode';
      if (!hits.length) { hits = unpadded.get(r.barcode.replace(/^0+/, '')) || []; how = 'size barcode (leading zeros ignored)'; }
      const ids = [...new Set(hits.map((s) => key(s.subproduct)))];
      if (ids.length === 1) matched.push({ ...r, listingId: ids[0], how, size: hits.map((s) => s.size).join('/') });
      else if (ids.length > 1) ambiguous.push({ ...r, listingIds: ids, how });
      else productLevel.push(r);
    }

    // Fallback: the catalogue Product's own barcode, only for Wyn City listings.
    if (productLevel.length) {
      const codes = productLevel.map((r) => r.barcode);
      const products = await db.collection('products')
        .find({ $or: [{ barcode: { $in: codes } }, { gtin: { $in: codes } }, { upc: { $in: codes } }] })
        .project({ barcode: 1, gtin: 1, upc: 1 }).toArray();
      const byProduct = new Map();
      for (const l of listings) { const k = key(l.product); if (!byProduct.has(k)) byProduct.set(k, []); byProduct.get(k).push(key(l._id)); }
      for (const r of productLevel) {
        const ps = products.filter((p) => [p.barcode, p.gtin, p.upc].map(normaliseBarcode).includes(r.barcode));
        const ids = [...new Set(ps.flatMap((p) => byProduct.get(key(p._id)) || []))];
        if (ids.length === 1) matched.push({ ...r, listingId: ids[0], how: 'catalogue product barcode', size: '' });
        else if (ids.length > 1) ambiguous.push({ ...r, listingIds: ids, how: 'catalogue product barcode' });
        else none.push(r);
      }
    }

    const groups = groupByListing(matched);
    const ambiguousIds = new Set(ambiguous.flatMap((a) => a.listingIds));
    const productIds = [...new Set([...groups.keys(), ...ambiguousIds].map((id) => key(listingById.get(id).product)))];
    const products = await db.collection('products')
      .find({ _id: { $in: productIds.map((id) => new mongoose.Types.ObjectId(id)) } })
      .project({ name: 1, brand: 1, submittedName: 1, nameAliases: 1 }).toArray();
    const brands = await db.collection('brands')
      .find({ _id: { $in: products.map((p) => p.brand).filter(Boolean) } }).project({ name: 1 }).toArray();
    const productById = new Map(products.map((p) => [key(p._id), p]));
    const brandById = new Map(brands.map((b) => [key(b._id), b.name]));

    const items = [];
    for (const [listingId, g] of groups) {
      const l = listingById.get(listingId);
      const p = productById.get(key(l.product)) || {};
      const candidates = [p.name, brandById.get(key(p.brand)), p.submittedName, ...(p.nameAliases || [])];
      const current = l.tenantLabel || '';
      const currentActive = current && key(l.tenantLabelProduct) === key(l.product);
      const score = g.proposed ? nameMatchScore(g.proposed, candidates) : null;
      let category;
      if (g.conflict) category = 'conflict';
      else if (current && g.proposed === current && currentActive) category = 'unchanged';
      else if (score < MIN_TENANT_LABEL_SCORE) category = 'low-score';
      // 40–59 passes the rule but often means the listing is linked to the
      // wrong catalogue product — shown apart, not pre-approved.
      else if (score < BORDERLINE_BELOW) category = 'borderline';
      else if (current && currentActive) category = 'replaces-label';
      else if (!current && sameName(g.proposed, p.name)) category = 'same-as-platform';
      else category = 'ready';
      items.push({
        category, listingId, productId: key(l.product), status: l.status || '', sku: l.sku || '',
        platformName: p.name || '', currentLabel: current, currentLabelActive: current ? (currentActive ? 'yes' : 'stale') : '',
        proposed: g.proposed || '', options: g.names, score,
        rows: g.rows.map((r) => `${r.name} [${r.barcode}${r.size ? ' ' + r.size : ''}${r.how !== 'size barcode' ? ', ' + r.how : ''}]`),
      });
    }
    const order = ['ready', 'borderline', 'replaces-label', 'same-as-platform', 'low-score', 'conflict', 'unchanged'];
    items.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.platformName.localeCompare(b.platformName));

    const count = (c) => items.filter((i) => i.category === c).length;
    const summary = {
      exportRows: all.length, rowsWithoutBarcode: noCode.length, rowsWithBarcode: withCode.length,
      rowsMatched: matched.length, rowsMatchingNothing: none.length, rowsMatchingSeveral: ambiguous.length,
      listings: items.length, ...Object.fromEntries(order.map((c) => [c, count(c)])),
    };

    // CSV: the editable approval sheet. apply=yes is pre-filled for "ready" only.
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    const csvPath = path.join(REPORT_DIR, `wyncity-tenant-labels-${TODAY}.csv`);
    const cols = ['apply', 'category', 'listingId', 'productId', 'platformName', 'currentLabel', 'proposedName', 'score', 'options', 'sourceRows'];
    fs.writeFileSync(csvPath, [cols.join(','), ...items.map((i) => [
      i.category === 'ready' ? 'yes' : '', i.category, i.listingId, i.productId, i.platformName, i.currentLabel,
      i.proposed, i.score ?? '', i.options.join(' | '), i.rows.join(' ; '),
    ].map(csvCell).join(','))].join('\n') + '\n');

    const esc = (s) => String(s ?? '').replace(/\|/g, '\\|');
    const table = (list) => list.length
      ? ['| Platform name | Current label | Proposed | Score | Export rows (barcode size) |', '|---|---|---|---|---|',
        ...list.map((i) => `| ${esc(i.platformName)} | ${esc(i.currentLabel)}${i.currentLabelActive === 'stale' ? ' (stale)' : ''} | ${esc(i.proposed || i.options.join(' / '))} | ${i.score ?? ''} | ${esc(i.rows.join('<br>'))} |`)].join('\n')
      : '_None._';
    const md = [
      `# Wyn City listing names — dry run ${TODAY}`, '',
      `Source: \`${path.basename(file)}\` (Odoo product.template export). Tenant: Wyn City (\`${tenant._id}\`). **Read-only — nothing written.**`, '',
      'Rules: match the barcode of each size (then the catalogue product barcode, Wyn City listings only); skip rows without a barcode; strip size endings; one name per listing; never touch the platform `Product.name`.', '',
      `Editable approval sheet: \`docs/reports/${path.basename(csvPath)}\` — only rows with \`apply=yes\` are written.`, '',
      '## Summary', '', ...Object.entries(summary).map(([k, v]) => `- ${k}: ${v}`), '',
      `## Ready (${count('ready')}) — new name, score ≥ 60, no existing label`, '', table(items.filter((i) => i.category === 'ready')), '',
      `## Borderline 40–59 (${count('borderline')}) — passes the rule, but check the listing is linked to the right product`, '', table(items.filter((i) => i.category === 'borderline')), '',
      `## Would replace an existing label (${count('replaces-label')})`, '', table(items.filter((i) => i.category === 'replaces-label')), '',
      `## Same as the platform name (${count('same-as-platform')}) — label changes nothing on screen; only pins it against future renames`, '', table(items.filter((i) => i.category === 'same-as-platform')), '',
      `## Low score < 40 (${count('low-score')}) — normally rejected; owner decides`, '', table(items.filter((i) => i.category === 'low-score')), '',
      `## Conflicting names (${count('conflict')}) — owner picks one`, '', table(items.filter((i) => i.category === 'conflict')), '',
      `## Already set (${count('unchanged')})`, '', table(items.filter((i) => i.category === 'unchanged')), '',
      `## Barcodes matching several listings (${ambiguous.length})`, '',
      ambiguous.length ? ['| Export name | Barcode | Listings |', '|---|---|---|', ...ambiguous.map((a) => `| ${esc(a.name)} | ${a.barcode} | ${a.listingIds.map((id) => esc(productById.get(key(listingById.get(id).product))?.name || id)).join('<br>')} |`)].join('\n') : '_None._', '',
      `## Barcodes matching nothing (${none.length})`, '',
      none.length ? ['| Line | Export name | Barcode |', '|---|---|---|', ...none.map((r) => `| ${r.line} | ${esc(r.name)} | ${r.barcode} |`)].join('\n') : '_None._', '',
      `## Rows without a barcode (${noCode.length}) — skipped`, '', noCode.map((r) => esc(r.name)).join(' · '), '',
    ].join('\n');
    const mdPath = path.join(REPORT_DIR, `wyncity-tenant-labels-dry-run-${TODAY}.md`);
    fs.writeFileSync(mdPath, md);
    console.log(JSON.stringify({ summary, report: mdPath, csv: csvPath }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

async function apply(csvFile) {
  const rows = parseCsv(fs.readFileSync(csvFile, 'utf8')).filter((r) => /^yes$/i.test(r.apply.trim()));
  if (!rows.length) throw new Error('No apply=yes rows in ' + csvFile);
  const { mongoose, db, tenant } = await connect();
  const oid = (v) => new mongoose.Types.ObjectId(v);
  try {
    const listings = await db.collection('subproducts')
      .find({ tenant: tenant._id, _id: { $in: rows.map((r) => oid(r.listingId)) } })
      .project({ product: 1, tenantLabel: 1, tenantLabelProduct: 1 }).toArray();
    const byId = new Map(listings.map((l) => [key(l._id), l]));
    const ops = [], audits = [], skipped = [];
    const now = new Date();
    for (const r of rows) {
      const name = r.proposedName.trim();
      const l = byId.get(r.listingId);
      if (!name) { skipped.push([r.listingId, 'no proposedName']); continue; }
      if (name.length > 200) { skipped.push([r.listingId, 'name over 200 characters']); continue; }
      if (!l) { skipped.push([r.listingId, 'not a Wyn City listing']); continue; }
      if (key(l.product) !== r.productId) { skipped.push([r.listingId, 'relinked to another product since the dry run']); continue; }
      if (l.tenantLabel === name && key(l.tenantLabelProduct) === key(l.product)) { skipped.push([r.listingId, 'already set']); continue; }
      ops.push({ updateOne: {
        filter: { _id: l._id, tenant: tenant._id, product: l.product },
        update: { $set: { tenantLabel: name, tenantLabelProduct: l.product, updatedAt: now } },
      } });
      audits.push({
        actorRole: 'system', action: 'SUBPRODUCT_TENANT_LABEL_SET', actionCategory: 'bulk',
        targetType: 'SubProduct', targetId: l._id, targetTenantId: tenant._id,
        justification: `Owner-approved bulk listing names from Wyn City Odoo export (matched by size barcode; ${path.basename(csvFile)}).`,
        changes: { before: { tenantLabel: l.tenantLabel ?? null, tenantLabelProduct: l.tenantLabelProduct ?? null },
          after: { tenantLabel: name, tenantLabelProduct: l.product } },
        result: 'success', timestamp: now,
      });
    }
    let modified = 0;
    if (ops.length) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const res = await db.collection('subproducts').bulkWrite(ops, { session, ordered: true });
          if (res.matchedCount !== ops.length) throw new Error(`Only ${res.matchedCount}/${ops.length} listings still matched; nothing written`);
          modified = res.modifiedCount;
          await db.collection('auditlogs').insertMany(audits, { session });
        });
      } finally { await session.endSession(); }
    }
    console.log(JSON.stringify({ approvedRows: rows.length, written: modified, auditLogs: ops.length ? audits.length : 0, skipped }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  const run = process.argv.includes('--apply') ? apply(arg('--approved')) : dryRun(arg('--file'));
  run.catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { stripSizeEnding, normaliseBarcode, sameName, groupByListing, parseCsv };
