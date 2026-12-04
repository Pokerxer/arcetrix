'use strict';

// Editorial and specification fields used by the product description page.
// Selecting nested fields individually also excludes embedded document IDs.
const fields = 'shortDescription tagline subType style sku barcode volumeMl proof region producer productionMethod vintage age ageStatement caskType flavorProfile foodPairings ingredients allergens servingSize servingsPerContainer averageRating reviewCount'.split(' ');
const sections = {
  tastingNotes: 'nose aroma palate taste finish mouthfeel appearance color',
  servingSuggestions: 'temperature glassware garnish mixers',
  nutritionalInfo: 'calories carbohydrates sugar protein fat sodium caffeine',
  isDietary: 'vegan vegetarian glutenFree dairyFree organic kosher halal sugarFree lowCalorie lowCarb',
  awards: 'name title organization year medal score',
  certifications: 'name issuedBy year',
  tags: 'name slug color description',
  flavors: 'name value color description',
};
const relations = ['tags', 'flavors'];
const projection = [...fields, ...Object.entries(sections).flatMap(([name, keys]) =>
  relations.includes(name) ? [name] : keys.split(' ').map(key => name + '.' + key))].join(' ');
const populate = relations.map(path => ({ path, select: sections[path] }));

function pick(row, keys) {
  return Object.fromEntries(keys.filter(key => row?.[key] != null).map(key => [key, row[key]]));
}

function publicDetails(product) {
  const result = pick(product, fields);
  for (const [name, keys] of Object.entries(sections)) {
    const value = product[name];
    if (value != null) result[name] = Array.isArray(value)
      ? value.filter(Boolean).map(item => pick(item, keys.split(' ')))
      : pick(value, keys.split(' '));
  }
  return result;
}

module.exports = { projection, populate, publicDetails };
