import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import manifest from '../../public/manifest.json';

const readAsset = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url));

it('uses the Arcetrix company mark for the admin identity', () => {
  const companyIcon = readFileSync(new URL('../../../arcetrix/src/app/icon.svg', import.meta.url));
  expect(readAsset('public/logo-short.svg').toString()).toBe(companyIcon.toString());
  expect(readAsset('public/logo.svg').toString()).toContain('>Arcetrix</text>');
});

it('uses the supplied 192px mark for the dashboard, App Router icon and POS installation', () => {
  const icon = readAsset('public/icons/pwa-192.png');
  for (const path of ['public/arcetrix-mark-white.png', 'public/logo-short.png', 'src/app/icon.png']) {
    expect(readAsset(path).equals(icon), path).toBe(true);
  }
});

it('keeps the previous Webpack asset path readable with the current Arcetrix mark', () => {
  const mark = readAsset('public/arcetrix-mark-white.png');
  expect(readAsset('public/arcetrix-mark.png').equals(mark)).toBe(true);
});

it('serves the multi-size Arcetrix favicon at its branded URL and the default browser path', () => {
  const favicon = readAsset('public/arcetrix-favicon.ico');
  expect(favicon.equals(readAsset('public/favicon.ico'))).toBe(true);
  expect(favicon.readUInt16LE(2)).toBe(1);
  const sizes = Array.from({ length: favicon.readUInt16LE(4) }, (_, index) => favicon[6 + index * 16]);
  expect(sizes).toEqual([16, 32, 48]);
});

it('provides readable Arcetrix POS icons at every declared size', () => {
  expect(manifest.name).toBe('Arcetrix Core POS');
  expect(manifest.icons.map(({ sizes }) => sizes)).toEqual(['192x192', '512x512']);
  for (const { src, sizes } of manifest.icons) {
    const png = readAsset(`public${new URL(src, 'http://localhost').pathname}`);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
});
