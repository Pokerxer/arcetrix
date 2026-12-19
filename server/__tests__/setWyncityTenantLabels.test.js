'use strict';
// Pure logic of scripts/set-wyncity-tenant-labels.js — size-ending stripping,
// barcode normalising and grouping rows into one name per listing.
const test = require('node:test');
const assert = require('node:assert/strict');
const { stripSizeEnding, normaliseBarcode, sameName, groupByListing } = require('../scripts/set-wyncity-tenant-labels');

test('strips size endings in their many spellings', () => {
  const cases = {
    'Nederburg 75cl': 'Nederburg',
    'Nederburg 25cl': 'Nederburg',
    'Absolut Extrakt - 70cl': 'Absolut Extrakt',
    'Alvisa VSOP 10yrs -1Ltr': 'Alvisa VSOP 10yrs',
    '8PM Grain Blended Whisky 1ltr': '8PM Grain Blended Whisky',
    'Amarula - 37.5cl': 'Amarula',
    'Baileys Salted Caramel 70 CL': 'Baileys Salted Caramel',
    'Baileys Strawberry 70CL': 'Baileys Strawberry',
    'Cantine Maschio Zero Alcohol-Free Sparkling Drink75cl': 'Cantine Maschio Zero Alcohol-Free Sparkling Drink',
    'Jack Daniels 1 litre': 'Jack Daniels',
    'Jack Daniels 1.75L': 'Jack Daniels',
    'Jack Daniels 1,5L': 'Jack Daniels',
    'Hennessy VS 750ml': 'Hennessy VS',
    'Hennessy VS (70cl)': 'Hennessy VS',
    'Aqualina 50cl X 20': 'Aqualina',
    'Heineken x6': 'Heineken',
    'Heineken 6x33cl': 'Heineken',
    'Heineken 6 pack': 'Heineken',
    'Heineken Pack of 12': 'Heineken',
    'Bacardi Mojito 35cl Can': 'Bacardi Mojito',
    'Budweiser Can 50cl': 'Budweiser',
    'Guinness Stout bottle 32.5cl': 'Guinness Stout',
    'Smirnoff X1 - 75cl': 'Smirnoff X1',
    'Coke 35cl PET': 'Coke',
    'Wine 2 Litres': 'Wine',
    'Jack Daniels 1L.': 'Jack Daniels',
    'Glenfiddich 12oz': 'Glenfiddich',
  };
  for (const [input, want] of Object.entries(cases)) assert.equal(stripSizeEnding(input), want, input);
});

test('keeps words that only look like sizes', () => {
  for (const name of [
    'Glenfiddich 12 Years', 'Aultmore Speyside Single Malt 12 Years 46%', 'Bottega Amarone 2016',
    'Absolut 100', '1883 Caramel Syrup', 'Can Ràfols Wine', 'Calvet Reserve Bordeaux 2012 Merlot/Cab Sauv',
    '12 Neon Shot cups', 'Jameson Black Barrel', 'Smirnoff X1', 'Coke Can', 'Star Beer Bottle',
  ]) assert.equal(stripSizeEnding(name), name, name);
});

test('never strips a name down to nothing', () => {
  assert.equal(stripSizeEnding('75cl'), '75cl');
  assert.equal(stripSizeEnding('  Gin  '), 'Gin');
});

test('normalises barcodes', () => {
  assert.equal(normaliseBarcode(' 5055939211152 '), '5055939211152');
  assert.equal(normaliseBarcode(5055939211152), '5055939211152');
  assert.equal(normaliseBarcode('5.055939211152E12'), '5055939211152');
  assert.equal(normaliseBarcode(''), '');
  assert.equal(normaliseBarcode(null), '');
});

test('names equal ignoring case, spacing and dash separators', () => {
  assert.ok(sameName('American Honey', 'american  honey'));
  assert.ok(!sameName('Amarula', 'Amarula Cream'));
});

test('groups rows by listing: one shared name, or a conflict', () => {
  const groups = groupByListing([
    { listingId: 'a', name: 'Nederburg 75cl', barcode: '1' },
    { listingId: 'a', name: 'Nederburg 25cl', barcode: '2' },
    { listingId: 'b', name: 'Amarula - 37.5cl', barcode: '3' },
    { listingId: 'b', name: 'Amarula Cream 75cl', barcode: '4' },
    { listingId: 'c', name: 'american honey 75cl', barcode: '5' },
    { listingId: 'c', name: 'American Honey - 37.5cl', barcode: '6' },
  ]);
  assert.equal(groups.get('a').proposed, 'Nederburg');
  assert.equal(groups.get('a').conflict, false);
  assert.equal(groups.get('a').rows.length, 2);
  assert.equal(groups.get('b').conflict, true);
  assert.deepEqual(groups.get('b').names, ['Amarula', 'Amarula Cream']);
  assert.equal(groups.get('b').proposed, null);
  // Case-only variants are one name; the better-capitalised one wins.
  assert.equal(groups.get('c').conflict, false);
  assert.equal(groups.get('c').proposed, 'American Honey');
});
