const mongoose = require('mongoose');
const Tag = require('../models/Tag');
const { createSlug, generateUniqueSlug } = require('../utils/slugify');
const { ValidationError } = require('../utils/errors');

async function createTag(name) {
  if (name.length < 2 || name.length > 60 || !createSlug(name)) {
    throw new ValidationError('Product tags must contain a usable name of 2–60 characters');
  }

  const slug = await generateUniqueSlug(name, candidate => Tag.exists({ slug: candidate }));
  try {
    return await Tag.create({ name, slug, type: 'general', status: 'active' });
  } catch (error) {
    if (error.code !== 11000) throw error;

    const existing = await Tag.findOne({ name });
    if (existing) return existing;

    const retrySlug = await generateUniqueSlug(name, candidate => Tag.exists({ slug: candidate }));
    return Tag.create({ name, slug: retrySlug, type: 'general', status: 'active' });
  }
}

async function resolveTagReferences(tags) {
  const ids = [];
  const names = new Set();
  for (const tag of tags) {
    if (mongoose.isObjectIdOrHexString(tag)) ids.push(tag);
    else if (typeof tag === 'string' && tag.trim()) names.add(tag.trim().toLowerCase());
  }
  if (!ids.length && !names.size) return [];

  const existing = await Tag.find({ $or: [{ _id: { $in: ids } }, { name: { $in: [...names] } }] });
  const existingNames = new Set(existing.map(tag => tag.name));
  const tagIds = existing.map(tag => tag._id);
  for (const name of names) {
    if (!existingNames.has(name)) tagIds.push((await createTag(name))._id);
  }
  return tagIds;
}

module.exports = resolveTagReferences;
