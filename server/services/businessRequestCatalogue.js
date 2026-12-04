'use strict';

const Product = require('../models/Product');
const { marketplaceWhereClause } = require('../constants/catalogKind');
const { canonicalReadMatch } = require('../constants/catalogScope');
const { escapeRegex } = require('../utils/escapeRegex');
const { createSlug } = require('../utils/slugify');

const eligibleCatalogue = () => ({
  status: 'approved', isPublished: true, ...canonicalReadMatch(), ...marketplaceWhereClause(),
});

const normalized = (value) => String(value || '').normalize('NFKD').replace(/\p{M}+/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

function catalogueImage(product) {
  const images = (product.images || []).filter(({ url, resourceType }) =>
    typeof url === 'string' && (/^https:\/\//i.test(url) || /^\/(?!\/)/.test(url)) && resourceType !== 'video');
  return images.find(image => image.isPrimary)?.url || images[0]?.url;
}

async function fillMissingCatalogueImages(items = []) {
  const missing = items.filter(item => item.product && !item.image);
  if (!missing.length) return items;
  const ids = [...new Set(missing.map(item => String(item.product)))];
  const products = await Product.find({ _id: { $in: ids }, ...eligibleCatalogue() }).select('images').lean();
  const images = new Map(products.map(product => [String(product._id), catalogueImage(product)]));
  return items.map(item => {
    const image = !item.image && item.product && images.get(String(item.product));
    return image ? { ...item, image } : item;
  });
}

function classifyCatalogueItems(items, candidates) {
  return items.map(item => {
    const key = normalized(item.name);
    if (!key) return { ...item, match: { status: 'external', candidates: [] } };
    const exact = [];
    const possible = [];
    for (const candidate of candidates) {
      const name = normalized(candidate.name);
      const brand = candidate.brand?.name;
      if (item.brand && brand && normalized(item.brand) !== normalized(brand)) continue;
      if (name === key) exact.push(candidate);
      else if (key.length >= 3 && name.startsWith(`${key}-`)) possible.push(candidate);
    }
    const matches = exact.length ? exact : possible;
    return {
      ...item,
      match: {
        status: exact.length === 1 ? 'exact' : matches.length ? 'possible' : 'external',
        candidates: matches.slice(0, 3).map(candidate => {
          const image = catalogueImage(candidate);
          return {
            product: String(candidate._id), name: candidate.name,
            ...(candidate.brand?.name && { brand: candidate.brand.name }),
            ...(image && { image }),
          };
        }),
      },
    };
  });
}

async function matchCatalogueItems(items) {
  if (!items.length) return [];
  const keys = [...new Set(items.map(item => createSlug(item.name)).filter(Boolean))];
  if (!keys.length) return classifyCatalogueItems(items, []);
  const candidates = await Product.find({
    ...eligibleCatalogue(),
    slug: { $in: keys.flatMap(key => key.length < 3 ? [key] : [key, new RegExp(`^${escapeRegex(key)}-`)]) },
  }).select('_id name brand images').limit(300).maxTimeMS(2000)
    .populate({ path: 'brand', select: 'name', options: { maxTimeMS: 2000 } }).lean();
  return classifyCatalogueItems(items, candidates);
}

module.exports = { eligibleCatalogue, catalogueImage, fillMissingCatalogueImages, classifyCatalogueItems, matchCatalogueItems };
