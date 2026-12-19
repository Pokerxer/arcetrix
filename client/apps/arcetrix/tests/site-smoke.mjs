import assert from "node:assert/strict";
import { test } from "node:test";

const origin = new URL(process.env.ARCETRIX_TEST_URL ?? "http://127.0.0.1:3014");
const marketingRoutes = [
  "/", "/core/", "/drinksharbour/", "/websites/", "/solutions/",
  "/about/", "/pricing/", "/contact/", "/support/",
  "/privacy/", "/terms/", "/payments-policy/",
  "/core/features/sell/", "/core/features/stock/", "/core/features/money/", "/core/features/people/",
  "/core/apps/",
];
const checkoutRoutes = ["/checkout/", "/checkout/return/"];
const managedPackages = ["brand-site", "showroom", "online-store"];

const pages = new Map();

function pageAt(path) {
  if (pages.has(path)) return pages.get(path);
  const page = fetch(new URL(path, origin), {
    headers: { "User-Agent": "Googlebot" },
    signal: AbortSignal.timeout(15_000),
  }).then(async (response) => {
    const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    return { status: response.status, url: new URL(response.url), headers: response.headers, html };
  });
  pages.set(path, page);
  return page;
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1].replaceAll("&amp;", "&");
}

function metadata(html, name) {
  const tag = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(([element]) => element)
    .find((element) => attribute(element, "name") === name);
  return tag ? attribute(tag, "content") : undefined;
}

function hrefs(page) {
  return [...page.html.matchAll(/<a\b[^>]*>/gi)]
    .flatMap(([tag]) => {
      const href = attribute(tag, "href");
      return href ? [new URL(href, page.url)] : [];
    });
}

function withTrailingSlash(pathname) {
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
}

test("public pages render a primary landmark and heading", async (t) => {
  await Promise.all([...marketingRoutes, ...checkoutRoutes].map((route) => t.test(route, async () => {
    const { status, html } = await pageAt(route);
    assert.equal(status, 200, `${route} must open directly`);
    assert.equal([...html.matchAll(/<main(?:\s|>)/gi)].length, 1, "primary landmark count");
    assert.equal([...html.matchAll(/<h1(?:\s|>)/gi)].length, 1, "primary heading count");
  })));
});

test("public pages distinguish themselves in search and keep checkout out of the index", async () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const route of marketingRoutes) {
    const { status, html } = await pageAt(route);
    assert.equal(status, 200, route);
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1].trim();
    const description = metadata(html, "description")?.trim();
    const canonical = [...html.matchAll(/<link\b[^>]*>/gi)]
      .map(([element]) => element)
      .find((element) => attribute(element, "rel") === "canonical");
    assert.ok(title, `${route} is missing a title`);
    assert.ok(description, `${route} is missing a description`);
    assert.ok(canonical, `${route} is missing a canonical link`);
    assert.equal(new URL(attribute(canonical, "href")).pathname, route);
    assert.ok(!titles.has(title), `${route} repeats another page title`);
    assert.ok(!descriptions.has(description), `${route} repeats another page description`);
    titles.add(title);
    descriptions.add(description);
  }
  for (const route of checkoutRoutes) {
    const { html } = await pageAt(route);
    assert.match(metadata(html, "robots") ?? "", /\bnoindex\b/, route);
  }
});

test("the public sitemap covers informational pages without listing private payment pages", async () => {
  const sitemap = await pageAt("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  const listed = new Set([...sitemap.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname));
  for (const route of marketingRoutes) assert.ok(listed.has(route), `${route} is missing from the sitemap`);
  for (const route of checkoutRoutes) assert.ok(!listed.has(route), `${route} is listed in the sitemap`);

  const robots = await pageAt("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.html, /^Sitemap:\s*https?:\/\/[^\s]+\/sitemap\.xml$/m);
});

test("navigation, policy and on-page links have live destinations", async () => {
  const paths = new Set();
  for (const route of [...marketingRoutes, ...checkoutRoutes]) {
    const source = await pageAt(route);
    const checked = new Set();
    for (const url of hrefs(source)) {
      if (url.origin !== origin.origin || checked.has(url.href)) continue;
      checked.add(url.href);
      paths.add(withTrailingSlash(url.pathname));
      const target = await pageAt(url.pathname + url.search);
      assert.equal(target.status, 200, `${route} links to ${url.pathname}${url.search}`);
      if (url.hash) {
        const id = decodeURIComponent(url.hash.slice(1));
        const ids = [...target.html.matchAll(/\sid="([^"]+)"/gi)].map((match) => match[1]);
        assert.ok(ids.includes(id), `${route} links to missing ${url.pathname}${url.hash}`);
      }
    }
  }
  for (const route of marketingRoutes) assert.ok(paths.has(route), `${route} is unreachable from site links`);
});

test("pricing leads to three website package checkouts and assisted Core enquiries", async () => {
  const pricing = await pageAt("/pricing/");
  const links = hrefs(pricing);
  const offers = new Set(links.filter((url) => withTrailingSlash(url.pathname) === "/checkout/")
    .map((url) => url.searchParams.get("plan")));
  assert.deepEqual(offers, new Set(managedPackages));
  const corePlans = new Set(links.filter((url) => withTrailingSlash(url.pathname) === "/contact/" && url.searchParams.get("interest") === "core")
    .map((url) => url.searchParams.get("plan")));
  for (const plan of ["starter", "growth", "pro", "enterprise", "venue", "custom"]) {
    assert.ok(corePlans.has(plan), `Core ${plan} needs an assisted enquiry link`);
  }
});

test("checkout displays the selected package totals and exposes a recovery path", async () => {
  for (const plan of managedPackages) {
    const route = `/checkout/?plan=${plan}`;
    const page = await pageAt(route);
    assert.equal(page.status, 200, route);
    assert.match(page.html, /Deposit due now/i, route);
    assert.match(page.html, /Build balance due/i, route);
    assert.ok(hrefs(page).some((link) => withTrailingSlash(link.pathname) === "/checkout/return/"), route);
  }
  const unknown = await pageAt("/checkout/?plan=unknown-plan");
  assert.equal(unknown.status, 200);
  assert.doesNotMatch(unknown.html, /Deposit due now/i);
  assert.ok(hrefs(unknown).some((link) => link.searchParams.get("plan") === "brand-site"));
  const statusPage = await pageAt("/checkout/return/");
  assert.match(statusPage.html, /<input\b[^>]*\sname="reference"/i);
});

test("unknown pages return a real 404", async () => {
  const { status } = await pageAt("/arcetrix-route-that-does-not-exist/");
  assert.equal(status, 404);
});

test("payment verification rejects a malformed reference without caching a result", async () => {
  const page = await pageAt("/api/checkout/verify/?reference=invalid");
  assert.equal(page.status, 400);
  assert.match(page.headers.get("content-type") ?? "", /application\/json/);
  assert.match(page.headers.get("cache-control") ?? "", /\bno-store\b/);
});

test("Core and website price ranges agree across product pages and pricing", async () => {
  for (const route of ["/", "/core/", "/core/apps/", "/solutions/", "/pricing/"]) {
    const { html } = await pageAt(route);
    assert.match(html, /US\$19(?!\d)/, route);
    assert.match(html, /₦15,000/, route);
    if (route === "/") {
      assert.ok(html.includes('class="region-ng">₦15,000</span>/month'));
      assert.ok(html.includes('/pricing/?region=international#core'));
    }
    if (route === "/core/" || route === "/pricing/" || route === "/solutions/") {
      assert.match(html, /US\$19–US\$199/, route);
      assert.match(html, /₦15,000–₦150,000/, route);
    }
  }
  for (const route of ["/websites/", "/pricing/"]) {
    const page = await pageAt(route);
    assert.match(page.html, /US\$990–US\$3,490/, route);
    for (const amount of ["US$495", "US$995", "US$1,745", "US$69", "US$129", "US$219", "₦225,000", "₦375,000", "₦600,000"]) {
      assert.ok(page.html.includes(amount), `${route} missing ${amount}`);
    }
    const quotes = hrefs(page).filter(link => withTrailingSlash(link.pathname) === "/contact/"
      && link.searchParams.get("region") === "international"
      && link.searchParams.get("interest") === "websites");
    assert.deepEqual(new Set(quotes.map(link => link.searchParams.get("plan"))), new Set(managedPackages));
  }
  const { html } = await pageAt("/pricing/");
  assert.match(html, /US\$88/);
  assert.match(html, /₦60,000/);
});
