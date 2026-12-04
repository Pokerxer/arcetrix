// services/banner.helpers.js — pure helpers for the banner module (no DB, no network)
'use strict';

// Enums mirrored from models/Banner.js so the AI layer can validate/snap without
// importing the Mongoose model (keeps these helpers dependency-free + testable).
const BANNER_TYPES = ['hero', 'promotional', 'category', 'product', 'seasonal', 'announcement', 'custom'];
const BANNER_PLACEMENTS = ['home_hero', 'home_secondary', 'shop', 'category_top', 'product_page', 'checkout', 'sidebar', 'footer', 'popup', 'header'];
const BANNER_VISIBLE_TO = ['all', 'guests', 'authenticated', 'new_customers', 'returning_customers', 'vip'];
const BANNER_AI_STYLES = ['playful', 'elegant', 'urgent', 'calm'];
const CONTENT_POSITIONS = ['top-left', 'top-center', 'top-right', 'center-left', 'center', 'center-right', 'bottom-left', 'bottom-center', 'bottom-right'];
const TEXT_ALIGNMENTS = ['left', 'center', 'right'];
// CTA button visual style (mirrors models/Banner.js ctaStyle enum). Lets the AI
// pick a button treatment that fits the tone it generated.
const BANNER_CTA_STYLES = ['primary', 'secondary', 'outline', 'text', 'custom'];

// Per-field AI authoring surfaced by the create-edit sparkle buttons. Mirrors the
// blog editor's per-block rewrite/expand/shorten (see blog.helpers isRewritableBlock).
const BANNER_TEXT_FIELDS = ['title', 'subtitle', 'ctaText'];
const AI_FIELD_ACTIONS = ['rewrite', 'expand', 'shorten', 'punchier'];
const ENHANCE_GOALS = ['urgency', 'engagement', 'trust', 'conversions'];

// Statuses the scheduling cron is allowed to auto-transition. draft/paused/
// archived are explicit human states the cron must never touch.
const MANAGED_STATUSES = ['scheduled', 'active', 'expired'];
const BANNER_DISPLAY_SORT = Object.freeze({ displayOrder: 1, priorityWeight: -1, createdAt: -1, _id: 1 });

function bannerAvailabilityFilter(now = new Date()) {
  return {
    isActive: true,
    status: { $in: ['active', 'scheduled'] },
    $and: [
      { $or: [{ status: 'active' }, { status: 'scheduled', isScheduled: true, startDate: { $lte: now } }] },
      { $or: [
        { isScheduled: { $ne: true } },
        { $and: [
          { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
          { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
        ] },
      ] },
    ],
  };
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

// Decide the status a scheduled banner *should* have right now, from its
// start/end window. Returns null for banners in an unmanaged status (draft/
// paused/archived) so the caller leaves them alone. Pure + testable — the cron
// just diffs this against the stored status.
function computeScheduledStatus(banner, now = new Date()) {
  if (!banner || !MANAGED_STATUSES.includes(banner.status)) return null;
  const start = banner.startDate ? new Date(banner.startDate) : null;
  const end = banner.endDate ? new Date(banner.endDate) : null;
  if (end && now > end) return 'expired';
  if (start && now < start) return 'scheduled';
  return 'active';
}

// A field can only be AI-enhanced when it's a known text field AND already has
// content to work on — an empty title has nothing for the model to improve.
function isEnhanceableField(field, value) {
  if (!BANNER_TEXT_FIELDS.includes(field)) return false;
  return String(value || '').trim().length > 0;
}

// Snap an arbitrary string to a known enum member (case-insensitive), else fallback.
function snapEnum(value, allowed, fallback = null) {
  const needle = String(value || '').trim().toLowerCase();
  return allowed.find((a) => a.toLowerCase() === needle) || fallback;
}

// Validate a hex color, returning the fallback when it isn't a #RRGGBB string.
function snapHexColor(value, fallback = '#1a1a2e') {
  return HEX_COLOR_RE.test(value) ? value : fallback;
}

// Max lengths for the copy fields, matching the model's schema limits so AI output
// never overflows the stored document.
const FIELD_LIMITS = { title: 60, subtitle: 100, ctaText: 30 };

// Clamp one enhanced field value to its length limit, collapsing whitespace.
function clampField(field, value) {
  const limit = FIELD_LIMITS[field] || 100;
  return String(value || '').replace(/\s+/g, ' ').trim().substring(0, limit);
}

// Tolerant JSON extraction for model output: raw JSON, ```json fences, control
// chars, or JSON embedded in prose. Returns `defaultValue` on total failure so
// callers can fall back to demo content instead of throwing.
function parseAiJson(text, defaultValue = {}) {
  if (!text || typeof text !== 'string') return defaultValue;

  let cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  cleaned = cleaned.replace(/[\x00-\x1f\x7f-\x9f]/g, '');

  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  const start = firstBrace === -1 ? firstBracket : (firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket));
  const lastBrace = cleaned.lastIndexOf('}');
  const lastBracket = cleaned.lastIndexOf(']');
  const end = lastBrace === -1 ? lastBracket : (lastBracket === -1 ? lastBrace : Math.max(lastBrace, lastBracket));

  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.substring(start, end + 1);
  }
  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return defaultValue;
      }
    }
    return defaultValue;
  }
}

// Normalize a raw AI banner object into a safe, schema-shaped record: clamp copy,
// validate colors, and snap position/alignment enums to known values.
function sanitizeBannerData(data) {
  const d = data && typeof data === 'object' ? data : {};
  const out = {
    title: clampField('title', typeof d.title === 'string' ? d.title : ''),
    subtitle: clampField('subtitle', typeof d.subtitle === 'string' ? d.subtitle : ''),
    ctaText: clampField('ctaText', typeof d.ctaText === 'string' ? d.ctaText : ''),
    backgroundColor: snapHexColor(d.backgroundColor, '#1a1a2e'),
    textColor: snapHexColor(d.textColor, '#ffffff'),
    tags: Array.isArray(d.tags) ? d.tags.slice(0, 10).map(String) : [],
    contentPosition: snapEnum(d.contentPosition, CONTENT_POSITIONS, 'center'),
    textAlignment: snapEnum(d.textAlignment, TEXT_ALIGNMENTS, 'center'),
    styleNote: typeof d.styleNote === 'string' ? d.styleNote : '',
  };

  // AI-picked banner OPTIONS. Only included when the model returned a value that
  // snaps to a known enum member — a missing/garbage field is omitted so it never
  // clobbers the user's existing choice when the preview is applied.
  const type = snapEnum(d.type, BANNER_TYPES, null);
  if (type) out.type = type;
  const placement = snapEnum(d.placement, BANNER_PLACEMENTS, null);
  if (placement) out.placement = placement;
  const ctaStyle = snapEnum(d.ctaStyle, BANNER_CTA_STYLES, null);
  if (ctaStyle) out.ctaStyle = ctaStyle;

  return out;
}

// ── Promotion page copy + SEO (/promotions/<slug> on the storefront) ──────────
// Limits mirror models/Banner.js (pageTitle 100 / pageDescription 1000 /
// seoTitle 60 / seoDescription 160), tightened where shorter reads better.
// Never writes title/subtitle/description: those are overlaid on the banner.
const PROMOTION_SEO_LIMITS = { pageTitle: 80, pageDescription: 600, seoTitle: 60, seoDescription: 160 };
const SEO_KEYWORD_MAX = 10;
const SEO_KEYWORD_LENGTH = 50;

// Cut at the last word boundary that fits, so clamped copy never ends mid-word.
function clampWords(value, limit) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit + 1);
  const space = cut.lastIndexOf(' ');
  return (space > limit * 0.6 ? cut.slice(0, space) : text.slice(0, limit)).replace(/[\s,;:.-]+$/, '');
}

// Accepts an array or a comma-separated string; returns unique, trimmed,
// lower-cased keywords, at most SEO_KEYWORD_MAX of them.
function normalizeSeoKeywords(value) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const keyword = item.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, SEO_KEYWORD_LENGTH).trim();
    if (keyword) seen.add(keyword);
    if (seen.size >= SEO_KEYWORD_MAX) break;
  }
  return [...seen];
}

// Shape raw model output into storable promotion fields. Missing fields come
// back as '' / [] so the editor can tell "AI had nothing" from a value.
function sanitizePromotionSeo(data) {
  const d = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const text = (field) => clampWords(typeof d[field] === 'string' ? d[field] : '', PROMOTION_SEO_LIMITS[field]);
  return {
    pageTitle: text('pageTitle').replace(/\s*[|\-–—:]\s*drinks\s*harbou?r\s*$/i, '').trim(),
    pageDescription: text('pageDescription'),
    // The storefront appends " | DrinksHarbour" itself; models add it anyway.
    seoTitle: text('seoTitle').replace(/\s*[|\-–—:]\s*drinks\s*harbou?r\s*$/i, '').trim(),
    seoDescription: text('seoDescription'),
    seoKeywords: normalizeSeoKeywords(d.seoKeywords),
  };
}

// Prompt for the promotion copy generator. The banner IMAGE is sent alongside
// (most promotional banners are image-only and carry the offer in the artwork),
// so the model is told to read it and never invent terms that are not shown.
function buildPromotionSeoPrompt({ title, subtitle, description, ctaText, ctaLink, hasImage } = {}) {
  const known = [
    title && `Title: "${title}"`,
    subtitle && `Subtitle: "${subtitle}"`,
    description && `Description: "${description}"`,
    ctaText && `Button text: "${ctaText}"`,
    ctaLink && `Button goes to: ${ctaLink}`,
  ].filter(Boolean).join('\n');
  return `Write the landing-page copy and SEO for a DrinksHarbour promotion. The page lives at /promotions/<slug> on drinksharbour.com, an Abuja-based Nigerian online drinks store. Customers are 18+.

${hasImage ? 'The attached image is the promotion banner. Read the offer, brands, products, prices and conditions from it.' : 'There is no image; work from the details below only.'}
${known ? `Details from the admin:\n${known}\n` : ''}
Rules:
- State only what the image or details show. Never invent prices, discounts, dates, free items or conditions.
- Prices are in Naira (₦). Use Nigerian English.
- No health claims, no appeals to under-18s, nothing that links drinking to success or driving.

Return ONLY this JSON:
{
  "pageTitle": "On-page headline, under 80 characters, names the offer",
  "pageDescription": "2-4 short sentences: what the offer is, which products or brands, how to get it, under 600 characters",
  "seoTitle": "Search result title, under 45 characters (the site appends ' | DrinksHarbour'), lead with the offer or brand",
  "seoDescription": "Search snippet, 120-155 characters, offer plus a reason to click, mention delivery in Abuja when it fits",
  "seoKeywords": ["5-8 lowercase search phrases a Nigerian shopper would type, e.g. brand + 'promo abuja'"]
}`;
}

// ── Storefront CTA links ─────────────────────────────────────────────────────
// Built from the RESOLVED context, never from an AI-generated URL.
//
// The storefront contract (verified against client/apps/platform):
//   /product/<slug>                              — product detail page
//   /shop?category=<slug>                        — ?category= resolves as a SLUG
//                                                  (an ObjectId matches products
//                                                  but leaves the page noindex
//                                                  with a generic hero)
//   /shop?category=<parent>&subcategory=<slug>   — canonical combined form; the
//                                                  API scopes the subcategory
//                                                  lookup by the parent slug
//   /shop?brand=<name>                           — ?brand= resolves by name/slug
//                                                  and matches the facet chip the
//                                                  sidebar itself writes
// Each builder falls back to a shop search on the name when no slug exists, so a
// slugless record still produces a link that lands on something.

const enc = encodeURIComponent;

/** Fallback for any target without a usable slug. */
function shopSearchLink(name) {
  const q = String(name || '').trim();
  return q ? `/shop?search=${enc(q)}` : '/shop';
}

function productCtaLink(product) {
  if (!product) return null;
  return product.slug ? `/product/${enc(product.slug)}` : shopSearchLink(product.name);
}

function categoryCtaLink(category) {
  if (!category) return null;
  return category.slug ? `/shop?category=${enc(category.slug)}` : shopSearchLink(category.name);
}

function subcategoryCtaLink(subcategory) {
  if (!subcategory) return null;
  if (!subcategory.slug) return shopSearchLink(subcategory.name);
  return subcategory.parentSlug
    ? `/shop?category=${enc(subcategory.parentSlug)}&subcategory=${enc(subcategory.slug)}`
    : `/shop?subcategory=${enc(subcategory.slug)}`;
}

function brandCtaLink(brand) {
  if (!brand) return null;
  // Name first: the shop's brand facet is keyed by name, so a name-based link
  // lights up the matching filter chip; the slug is the fallback.
  const key = brand.name || brand.slug;
  return key ? `/shop?brand=${enc(key)}` : '/shop';
}

/**
 * Pick the single CTA the banner should use for a resolved context, most
 * specific target first. Returns `{ linkType, ctaLink }` or null when there is
 * no context to link to.
 */
function buildCtaFromContext(context) {
  // A default parameter only fires on `undefined`, and an absent context
  // arrives as `null` from the controller — guard explicitly.
  const resolved = context || {};
  if (resolved.product) return { linkType: 'product', ctaLink: productCtaLink(resolved.product) };
  if (resolved.subcategory) return { linkType: 'category', ctaLink: subcategoryCtaLink(resolved.subcategory) };
  if (resolved.category) return { linkType: 'category', ctaLink: categoryCtaLink(resolved.category) };
  if (resolved.brand) return { linkType: 'brand', ctaLink: brandCtaLink(resolved.brand) };
  return null;
}

module.exports = {
  BANNER_TYPES,
  BANNER_PLACEMENTS,
  BANNER_VISIBLE_TO,
  BANNER_AI_STYLES,
  BANNER_TEXT_FIELDS,
  AI_FIELD_ACTIONS,
  ENHANCE_GOALS,
  BANNER_CTA_STYLES,
  CONTENT_POSITIONS,
  TEXT_ALIGNMENTS,
  FIELD_LIMITS,
  MANAGED_STATUSES,
  BANNER_DISPLAY_SORT,
  bannerAvailabilityFilter,
  computeScheduledStatus,
  isEnhanceableField,
  snapEnum,
  snapHexColor,
  clampField,
  parseAiJson,
  sanitizeBannerData,
  PROMOTION_SEO_LIMITS,
  normalizeSeoKeywords,
  sanitizePromotionSeo,
  buildPromotionSeoPrompt,
  productCtaLink,
  categoryCtaLink,
  subcategoryCtaLink,
  brandCtaLink,
  buildCtaFromContext,
};
