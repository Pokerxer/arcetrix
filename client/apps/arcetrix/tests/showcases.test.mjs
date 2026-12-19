import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";

const pages = {
  core: ["counter", "warehouse", "reports"],
  drinksharbour: ["cellar", "dispatch"],
  solutions: ["counter", "warehouse", "lounge", "cellar"],
  websites: ["desktop", "mobile"],
};

for (const [route, scenes] of Object.entries(pages)) {
  test(`${route} has an accessible selector, one initial view and complete artwork`, () => {
    const html = readFileSync(new URL(`../.next/server/app/${route}.html`, import.meta.url), "utf8");
    const field = html.match(/<fieldset[^>]*data-showcase[^>]*>[\s\S]*?<\/fieldset>/)?.[0];
    assert.ok(field, "missing product showcase");
    assert.match(field, /<legend[^>]*>[^<]+<\/legend>/);
    const controls = field.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    assert.equal(controls.length, scenes.length);
    assert.equal(controls.filter((c) => c.includes("checked")).length, 1);
    const initial = route === "solutions" ? "lounge" : scenes[0];
    assert.ok(controls.find((c) => c.includes("checked")).includes(`value="${initial}"`));
    assert.equal(new Set(controls.map((c) => c.match(/name="([^"]+)"/)[1])).size, 1);
    const links = [...field.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(links.length, route === "websites" ? 0 : scenes.length);
    for (const link of links) {
      const [path, anchor] = link.split("#");
      const target = path
        ? readFileSync(new URL(`../.next/server/app${path.slice(0, -1)}.html`, import.meta.url), "utf8")
        : html;
      assert.ok(anchor && target.includes(`id="${anchor}"`), `Missing showcase destination ${link}`);
    }
    for (const scene of scenes) {
      const path = `/art/studio/${scene}.webp`;
      assert.ok(field.includes(`src="${path}"`), path);
      const file = new URL(`../public${path}`, import.meta.url);
      assert.ok(existsSync(file), path);
      const bytes = readFileSync(file);
      assert.equal(bytes.toString("ascii", 8, 16), "WEBPVP8X");
      assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [1280, 896]);
    }
  });
}
