#!/usr/bin/env node
/**
 * One-purpose codemod: route hardcoded Naira (₦ / 'NGN') in Arcetrix Core
 * (client/apps/admin/src) through the tenant currency in src/lib/currency.ts.
 *
 *   node scripts/currency-codemod.cjs            # dry run: counts + report
 *   node scripts/currency-codemod.cjs --write    # apply
 *
 * Re-runnable: rewritten code no longer contains ₦/'NGN', so a second run is a
 * no-op except for whatever was added since. Uses the TypeScript AST, so
 * comments, type unions, option lists (`['NGN','USD']`), `case 'NGN':`, and
 * symbol maps (`NGN: '₦'`) are left alone. See docs/superpowers/specs/RESUME-core-tenant-currency.md.
 */
const fs = require('fs');
const path = require('path');
const ts = require(path.join(__dirname, '../client/apps/admin/node_modules/typescript'));

const ROOT = path.join(__dirname, '../client/apps/admin/src');
const WRITE = process.argv.includes('--write');

// Stay NGN on purpose (see lib/currency.ts header).
const EXCLUDE = [
  /\.test\.tsx?$/,
  /\.d\.ts$/,
  /^lib\/currency\.ts$/,
  /^app\/shared\/erm\//,
  /^app\/shared\/upgrade-required\//,
  /^services\/erm\.service\.ts$/,
  /^app\/shared\/price-checker\//,
  /^components\/price-checker\//,
  /^app\/\(kiosk\)|^app\/kiosk\//,
  /^app\/shared\/ecommerce\/tenant\//,
  // Settled by DrinksHarbour in NGN (Paystack/Kora), not tenant base money.
  // Files already converted there import '@/lib/currency-ngn' (fixed NGN).
  /^app\/shared\/delivery-settings\//,
  /^app\/shared\/ads\//,
  /^app\/shared\/contacts\/contact-wallet\.tsx$/,
  /^app\/shared\/merchant-orders\//,
  /^app\/shared\/venue\//,
  /^app\/shared\/whatsapp-orders\//,
  /^utils\/print\/whatsapp-order-print\.ts$/,
  /^services\/merchant-order\.service\.ts$/,
  /^lib\/currency-ngn\.ts$/,
];

const CODE_RE = /\bNGN\b/g;
const SYM_RE = /₦/g;
const CUR_KEY = /^[A-Z]{3}$/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

function inType(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n)) return true;
    if (ts.isStatement(n) || ts.isSourceFile(n)) return false;
  }
  return false;
}

function inFunction(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n)) return true;
  }
  return false;
}

function tplEscape(s) {
  return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

const report = { files: 0, edits: 0, moduleLevel: [], skipped: [] };

for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (EXCLUDE.some((re) => re.test(rel))) continue;
  const src = fs.readFileSync(file, 'utf8');
  if (!/₦|NGN/.test(src)) continue;

  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
  const edits = [];
  const used = new Set();
  const note = (node, why) =>
    report.skipped.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${why}: ${node.getText().slice(0, 60)}`);

  const sym = () => (used.add('getCurrencySymbol'), '${getCurrencySymbol()}');
  const code = () => (used.add('getCurrencyCode'), '${getCurrencyCode()}');
  const toTemplateBody = (text) => tplEscape(text).replace(SYM_RE, sym).replace(CODE_RE, code);

  function push(node, text) {
    edits.push({ start: node.getStart(), end: node.getEnd(), text });
    if (!inFunction(node)) {
      report.moduleLevel.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    }
  }

  function visitString(node) {
    const text = node.text;
    if (!SYM_RE.test(text) && !CODE_RE.test(text)) return;
    SYM_RE.lastIndex = 0; CODE_RE.lastIndex = 0;
    const p = node.parent;
    if (inType(node)) return;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p)) return;
    if (ts.isPropertyAssignment(p) && p.name === node) return; // { 'NGN': … }
    if (ts.isElementAccessExpression(p)) return note(node, 'element access');
    if (ts.isCaseClause(p)) return note(node, 'case clause');
    if (ts.isArrayLiteralExpression(p) && CUR_KEY.test(text)) return note(node, 'option list');
    if (ts.isPropertyAssignment(p) && CUR_KEY.test(p.name.getText().replace(/['"]/g, ''))) {
      return note(node, 'symbol map');
    }
    const inJsxAttr = ts.isJsxAttribute(p);
    if (inJsxAttr && text === 'NGN') return note(node, 'jsx attr value');

    let expr;
    if (text === '₦') expr = (used.add('getCurrencySymbol'), 'getCurrencySymbol()');
    else if (text === 'NGN') expr = (used.add('getCurrencyCode'), 'getCurrencyCode()');
    else expr = '`' + toTemplateBody(text) + '`';
    push(node, inJsxAttr ? `{${expr}}` : expr);
  }

  function visitTemplatePart(node) {
    const raw = node.getText();
    if (!SYM_RE.test(raw) && !CODE_RE.test(raw)) return;
    SYM_RE.lastIndex = 0; CODE_RE.lastIndex = 0;
    if (inType(node)) return;
    // Delimiters (` ${ }) never contain ₦/NGN, so replace in the raw slice.
    push(node, raw.replace(SYM_RE, sym).replace(CODE_RE, code));
  }

  function visitJsxText(node) {
    const raw = node.getText();
    if (!SYM_RE.test(raw) && !CODE_RE.test(raw)) return;
    SYM_RE.lastIndex = 0; CODE_RE.lastIndex = 0;
    push(
      node,
      raw
        .replace(SYM_RE, () => (used.add('getCurrencySymbol'), '{getCurrencySymbol()}'))
        .replace(CODE_RE, () => (used.add('getCurrencyCode'), '{getCurrencyCode()}'))
    );
  }

  // Intl calls formatting in the tenant currency should use its locale too.
  function visitCall(node) {
    const args = node.arguments || [];
    const first = args[0];
    if (!first || !ts.isStringLiteral(first) || !/^en-(NG|US)$/.test(first.text)) return;
    const opts = args.find(
      (a) => ts.isObjectLiteralExpression(a) &&
        a.properties.some((pr) => ts.isPropertyAssignment(pr) && pr.name.getText() === 'currency' && /NGN/.test(pr.initializer.getText()))
    );
    if (!opts) return;
    used.add('getCurrencyLocale');
    push(first, 'getCurrencyLocale()');
  }

  (function visit(node) {
    if (ts.isStringLiteral(node)) visitString(node);
    else if (ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) visitTemplatePart(node);
    else if (ts.isJsxText(node)) visitJsxText(node);
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) visitCall(node);
    ts.forEachChild(node, visit);
  })(sf);

  if (!edits.length) continue;
  // Nested edits cannot happen (string/template/jsx-text leaves), but the
  // locale edit sits inside a call whose other args may be edited: all are
  // disjoint leaves, so plain reverse order is safe.
  edits.sort((a, b) => b.start - a.start);
  let out = src;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  const names = [...used].sort();
  const existing = out.match(/import\s*\{([^}]*)\}\s*from\s*['"]@\/lib\/currency['"];?/);
  if (existing) {
    const have = existing[1].split(',').map((s) => s.trim()).filter(Boolean);
    const merged = [...new Set([...have, ...names])].sort();
    out = out.replace(existing[0], `import { ${merged.join(', ')} } from '@/lib/currency';`);
  } else {
    const line = `import { ${names.join(', ')} } from '@/lib/currency';\n`;
    const sf2 = ts.createSourceFile(file, out, ts.ScriptTarget.Latest, true, kind);
    const imports = sf2.statements.filter((s) => ts.isImportDeclaration(s));
    let at;
    if (imports.length) at = imports[imports.length - 1].getEnd() + 1;
    else {
      const directives = sf2.statements.filter(
        (s) => ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression)
      );
      at = directives.length ? directives[directives.length - 1].getEnd() + 1 : 0;
    }
    out = out.slice(0, at) + line + out.slice(at);
  }

  report.files++;
  report.edits += edits.length;
  if (WRITE) fs.writeFileSync(file, out);
}

console.log(`${WRITE ? 'Rewrote' : 'Would rewrite'} ${report.edits} spots in ${report.files} files.`);
console.log(`\nModule-level (evaluated at import; seeded from localStorage) — ${report.moduleLevel.length}:`);
console.log(report.moduleLevel.join('\n'));
console.log(`\nLeft for manual review — ${report.skipped.length}:`);
console.log(report.skipped.join('\n'));
