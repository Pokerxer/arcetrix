const origin = 'https://www.drinksharbour.com';
const keyLocation = `${origin}/indexnow-key.txt`;
const indexNow = 'https://api.indexnow.org/indexnow';

const publishedPaths = new Set([
  '/', '/shop', '/catalogue', '/categories', '/brands', '/blog', '/deals', '/bulk-drinks',
  '/shipping-info', '/about', '/contact', '/faqs', '/authenticity-guarantee', '/returns',
  '/venues', '/vendors', '/occasions',
]);
const publicDetailPath = /^\/(?:(?:product|brands|blog|delivery|vendors|venues)\/[a-z0-9-]+|(?:categories|occasions)\/[a-z0-9-]+(?:\/[a-z0-9-]+)?)$/;

function normalizeUrl(raw) {
  const url = new URL(raw, origin);
  if (url.origin !== origin || url.username || url.password || url.hash) {
    throw new Error('Use canonical DrinksHarbour HTTPS URLs or root-relative paths without fragments.');
  }
  if (!publishedPaths.has(url.pathname) && !publicDetailPath.test(url.pathname)) {
    throw new Error(`Use a public storefront URL. Unsupported path: ${url.pathname}`);
  }

  const category = url.searchParams.get('category');
  const subcategory = url.searchParams.get('subcategory');
  if (url.search) {
    if (url.pathname !== '/shop' || !category || !/^[a-z0-9-]+$/.test(category) ||
        (subcategory !== null && !/^[a-z0-9-]+$/.test(subcategory)) ||
        url.searchParams.size !== (subcategory ? 2 : 1)) {
      throw new Error('Search and filter URLs are excluded. Only canonical shop category and subcategory URLs are accepted.');
    }
    url.search = new URLSearchParams({ category, ...(subcategory ? { subcategory } : {}) }).toString();
  }

  return url.href;
}

async function main(args) {
  const urls = [...new Set(args.filter(arg => arg !== '--submit').map(normalizeUrl))];
  if (!urls.length || urls.length > 10_000) {
    throw new Error('Provide 1 to 10,000 URLs changed, added or removed since the last submission.');
  }
  if (!args.includes('--submit')) {
    process.stdout.write(`Dry run. ${urls.length} URL(s):\n${urls.join('\n')}\n`);
    return;
  }

  const key = process.env.INDEXNOW_KEY?.trim() ?? '';
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    throw new Error('Set INDEXNOW_KEY to the same verification value configured on the production platform.');
  }
  const proof = await fetch(keyLocation, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (!proof.ok || (await proof.text()).trim() !== key) {
    throw new Error('The live IndexNow verification file is missing or does not match INDEXNOW_KEY.');
  }

  const result = await fetch(indexNow, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList: urls }),
    signal: AbortSignal.timeout(15_000),
  });
  if (result.status !== 200 && result.status !== 202) {
    throw new Error(`IndexNow returned HTTP ${result.status}. No submission was confirmed.`);
  }
  process.stdout.write(`IndexNow received ${urls.length} URL(s) (HTTP ${result.status}).\n`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
