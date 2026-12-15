// services/selfAccount.service.js
//
// The signed-in user's own account (Arcetrix Core avatar menu + storefront
// "My account"): read profile, edit identity fields, notification
// preferences, avatar.
//
// Every write is an ALLOWLIST. The admin path (user.service.updateUser) uses a
// denylist and copies the rest of the body, which made wallet balances, MFA
// flags, POS permissions, employee bank details and — for admins — role/tenant
// writable through PUT /me. Self-service must never route through it.
//
// The express-validator chains on these routes are inert (validate middleware
// returns next() unconditionally), so every rule lives here. Contract is
// documented in docs/superpowers/specs/RESUME-core-user-account.md.

const User = require('../models/User');
const { ValidationError, NotFoundError } = require('../utils/errors');
const { ALL_CATEGORIES: CATEGORIES, PLATFORM_CATEGORIES, EMAIL_CATEGORIES, allowedTypes } = require('./tenantNotificationRecipients');

const TENANT_FIELDS = 'name slug logo city state country primaryColor subscriptionStatus';

// Defense in depth on top of the query projection: never return these.
const SECRET_FIELDS = [
  'passwordHash', 'mfaSecret', 'mfaBackupCodes', 'posPinHash',
  'emailVerificationToken', 'emailVerificationExpires', 'passwordResetToken', 'passwordResetExpires',
  'platformContactNotes', 'marketplacePaymentLink', 'shopInterestSync', 'customRoleAssignmentId',
  'loginScope', '__v', 'tokenVersion',
];
const PROFILE_PROJECTION = '-passwordHash -emailVerificationToken -passwordResetToken -emailVerificationExpires -passwordResetExpires -mfaSecret -mfaBackupCodes -posPinHash';

const NOTIFICATION_CATEGORY_LABELS = {
  stock: 'Low stock alerts',
  performance: 'Product performance',
  suggestions: 'Product suggestions',
  products: 'Catalogue approvals and rejections',
  expiry: 'Batch expiry alerts',
  approvals: 'Products and reviews awaiting approval',
  newTenants: 'New tenant sign-ups',
  system: 'System notices and occasion requests',
};
const NOTIFICATION_CATEGORY_DESCRIPTIONS = {
  stock: 'When a product runs low or is forecast to run out.',
  performance: 'Sales trends for your products.',
  suggestions: 'Restock and range suggestions.',
  products: 'When the platform approves or rejects a product you submitted.',
  expiry: 'Batches that have expired or will expire soon.',
  approvals: 'New products and reviews waiting for platform review.',
  newTenants: 'A new business signs up. Nothing sends this notice yet; your choice applies once it does.',
  system: 'Platform notices and new occasion requests. Urgent security and critical notices always arrive, even with this off.',
};
// In-app exists for every category. Email is opt-in and exists only for the
// EMAIL_CATEGORIES (stock, expiry). WhatsApp/SMS are refused, not stored, so
// the UI never shows a switch that does nothing.
const channelsFor = (category) => (EMAIL_CATEGORIES.includes(category) ? ['inApp', 'email'] : ['inApp']);

const LANGUAGES = ['en', 'fr'];
const CURRENCIES = ['NGN', 'USD', 'EUR', 'GBP'];
const PROFILE_FIELDS = ['firstName', 'lastName', 'phone', 'phoneNumber', 'avatar'];
const PREFERENCE_FIELDS = ['notifications', 'language', 'preferredCurrency'];
const PHONE = /^\+?\d{7,15}$/;
const PUBLIC_ID = /^[A-Za-z0-9_\-/.]{1,255}$/;
const MAX_URL = 2048;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
  && Object.getPrototypeOf(v) === Object.prototype;

function rejectUnknown(body, allowed, what) {
  if (!isPlainObject(body)) throw new ValidationError(`${what} must be a JSON object`);
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) {
    throw new ValidationError(`These ${what} fields cannot be changed here: ${unknown.join(', ')}`);
  }
  if (!Object.keys(body).length) throw new ValidationError(`No ${what} changes provided`);
}

function avatarHosts() {
  const extra = (process.env.AVATAR_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return ['res.cloudinary.com', ...extra];
}

/** https URL on an allowlisted upload host. No regex on the raw string (the old one backtracked exponentially). */
function parseAvatarUrl(value) {
  if (typeof value !== 'string' || !value || value.length > MAX_URL) {
    throw new ValidationError('Avatar must be an https image URL');
  }
  let url;
  try { url = new URL(value); } catch { throw new ValidationError('Avatar must be an https image URL'); }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new ValidationError('Avatar must be an https image URL');
  }
  if (!avatarHosts().includes(url.hostname.toLowerCase())) {
    throw new ValidationError('Avatar must be uploaded through the account photo upload');
  }
  return url.href;
}

function parseAvatar(value) {
  if (typeof value === 'string') return { url: parseAvatarUrl(value) };
  if (!isPlainObject(value)) throw new ValidationError('Avatar must be { url, publicId? }');
  const extra = Object.keys(value).filter((k) => !['url', 'publicId'].includes(k));
  if (extra.length) throw new ValidationError(`Unsupported avatar fields: ${extra.join(', ')}`);
  const avatar = { url: parseAvatarUrl(value.url) };
  if (value.publicId !== undefined && value.publicId !== '' && value.publicId !== null) {
    if (typeof value.publicId !== 'string' || !PUBLIC_ID.test(value.publicId) || value.publicId.includes('..')) {
      throw new ValidationError('Invalid avatar publicId');
    }
    // Stored for reference only — never used to delete a Cloudinary asset,
    // because the client chose it.
    avatar.publicId = value.publicId;
  }
  return avatar;
}

function nameField(value, field, required) {
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new ValidationError(`${field} is required`);
  if (trimmed.length > 50) throw new ValidationError(`${field} cannot exceed 50 characters`);
  return trimmed;
}

function normalizeNotificationPreferences(stored) {
  const out = {};
  for (const key of Object.keys(CATEGORIES)) {
    out[key] = { inApp: stored?.[key]?.inApp !== false };
    // Email is opt-in: only an explicit true counts.
    if (EMAIL_CATEGORIES.includes(key)) out[key].email = stored?.[key]?.email === true;
  }
  return out;
}

function notificationCategories(user) {
  let types = [];
  try { types = user ? allowedTypes(user) : []; } catch { types = []; }
  return Object.entries(CATEGORIES).map(([key, typesInCategory]) => ({
    key,
    label: NOTIFICATION_CATEGORY_LABELS[key] || key,
    description: NOTIFICATION_CATEGORY_DESCRIPTIONS[key] || '',
    channels: channelsFor(key),
    platform: Object.hasOwn(PLATFORM_CATEGORIES, key),
    available: typesInCategory.some((t) => types.includes(t)),
  }));
}

/** Shape returned by GET/PUT /me — the stored user minus secrets plus profile conveniences. */
function presentOwnProfile(user, authUser) {
  const profile = { ...user };
  for (const field of SECRET_FIELDS) delete profile[field];
  const tenant = user.tenant && typeof user.tenant === 'object' && user.tenant.slug
    ? { ...user.tenant, subdomain: `${user.tenant.slug}.drinksharbour.com` }
    : user.tenant || null;
  return {
    ...profile,
    tenant,
    name: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.displayName || user.email,
    avatarUrl: user.avatar?.url || null,
    businessName: tenant && typeof tenant === 'object' ? tenant.name || null : null,
    mfaEnabled: user.mfaEnabled === true,
    notificationPreferences: normalizeNotificationPreferences(user.notificationPreferences),
    notificationCategories: notificationCategories(authUser || user),
  };
}

async function writeOwn(userId, update) {
  const user = await User.findOneAndUpdate(
    { _id: userId, status: 'active' },
    update,
    { new: true, runValidators: true }
  )
    .populate('tenant', TENANT_FIELDS)
    .select(PROFILE_PROJECTION)
    .lean();
  if (!user) throw new NotFoundError('User not found');
  return user;
}

async function getOwnProfile(userId, authUser) {
  const [user, codes] = await Promise.all([
    User.findById(userId)
      .populate('tenant', TENANT_FIELDS)
      .select(PROFILE_PROJECTION)
      .lean(),
    // Count only: the codes themselves never leave the server after setup.
    User.findById(userId).select('+mfaBackupCodes mfaEnabled').lean(),
  ]);
  if (!user) throw new NotFoundError('User not found');
  return {
    ...presentOwnProfile(user, authUser),
    mfaBackupCodesRemaining: codes?.mfaEnabled && Array.isArray(codes.mfaBackupCodes) ? codes.mfaBackupCodes.length : 0,
  };
}

async function updateOwnProfile(userId, body, authUser) {
  rejectUnknown(body, PROFILE_FIELDS, 'profile');
  if (body.phone !== undefined && body.phoneNumber !== undefined) {
    throw new ValidationError('Send phone only once');
  }
  const $set = {};
  const $unset = {};

  if (body.firstName !== undefined) $set.firstName = nameField(body.firstName, 'First name', true);
  if (body.lastName !== undefined) {
    const lastName = nameField(body.lastName, 'Last name', false);
    if (lastName) $set.lastName = lastName; else $unset.lastName = '';
  }
  const phone = body.phone !== undefined ? body.phone : body.phoneNumber;
  if (phone !== undefined) {
    if (phone === null || phone === '') $unset.phone = '';
    else {
      if (typeof phone !== 'string') throw new ValidationError('Phone must be text');
      const compact = phone.replace(/[\s()-]/g, '');
      if (!PHONE.test(compact)) throw new ValidationError('Please provide a valid phone number');
      $set.phone = compact;
    }
  }
  if (body.avatar !== undefined) {
    if (body.avatar === null || body.avatar === '') $unset.avatar = '';
    else $set.avatar = parseAvatar(body.avatar);
  }

  if ($set.firstName !== undefined || $set.lastName !== undefined || $unset.lastName !== undefined) {
    let first = $set.firstName;
    let last = $unset.lastName !== undefined ? '' : $set.lastName;
    if (first === undefined || last === undefined) {
      const current = await User.findById(userId).select('firstName lastName').lean();
      if (!current) throw new NotFoundError('User not found');
      if (first === undefined) first = current.firstName;
      if (last === undefined) last = current.lastName;
    }
    $set.displayName = [first, last].filter(Boolean).join(' ');
  }

  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  return presentOwnProfile(await writeOwn(userId, update), authUser);
}

async function updateOwnPreferences(authUser, body) {
  rejectUnknown(body, PREFERENCE_FIELDS, 'preference');
  const $set = {};
  if (body.notifications !== undefined) {
    if (!isPlainObject(body.notifications) || !Object.keys(body.notifications).length) {
      throw new ValidationError('notifications must be { <category>: { inApp?: boolean, email?: boolean } }');
    }
    for (const [category, channels] of Object.entries(body.notifications)) {
      if (!Object.hasOwn(CATEGORIES, category)) {
        throw new ValidationError(`Unknown notification category: ${category}`);
      }
      if (!isPlainObject(channels) || !Object.keys(channels).length) {
        throw new ValidationError(`notifications.${category} must be { inApp: boolean }`);
      }
      for (const [channel, enabled] of Object.entries(channels)) {
        if (!channelsFor(category).includes(channel)) {
          throw new ValidationError(`Channel ${channel} is not available for ${category} notifications`);
        }
        if (typeof enabled !== 'boolean') {
          throw new ValidationError(`notifications.${category}.${channel} must be true or false`);
        }
        $set[`notificationPreferences.${category}.${channel}`] = enabled;
      }
    }
  }
  if (body.language !== undefined) {
    if (!LANGUAGES.includes(body.language)) throw new ValidationError(`language must be one of ${LANGUAGES.join(', ')}`);
    $set.language = body.language;
  }
  if (body.preferredCurrency !== undefined) {
    if (!CURRENCIES.includes(body.preferredCurrency)) {
      throw new ValidationError(`preferredCurrency must be one of ${CURRENCIES.join(', ')}`);
    }
    $set.preferredCurrency = body.preferredCurrency;
  }
  const user = await writeOwn(authUser._id, { $set });
  return {
    notificationPreferences: normalizeNotificationPreferences(user.notificationPreferences),
    notificationCategories: notificationCategories(authUser),
    language: user.language,
    preferredCurrency: user.preferredCurrency,
  };
}

/**
 * POST /avatar: multipart file field `avatar` (uploaded to Cloudinary
 * drinksharbour/avatars) or JSON { avatarUrl } on an allowlisted host.
 */
async function setOwnAvatar(userId, body = {}, file = null) {
  let avatar;
  if (file) {
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      throw new ValidationError('Avatar must be a JPEG, PNG, WebP or GIF image');
    }
    const cloudinary = require('./cloudinary.service');
    const uploaded = await cloudinary.uploadImage(file.buffer, { folder: 'avatars', tags: ['avatar'] });
    avatar = { url: uploaded.url, publicId: uploaded.publicId };
  } else {
    if (body.avatarUrl === undefined) throw new ValidationError('Provide an avatar file or avatarUrl');
    avatar = { url: parseAvatarUrl(body.avatarUrl) };
  }
  const user = await writeOwn(userId, { $set: { avatar } });
  return { avatar: user.avatar || avatar, avatarUrl: (user.avatar || avatar).url };
}

async function removeOwnAvatar(userId) {
  await writeOwn(userId, { $unset: { avatar: '' } });
  return { avatar: null, avatarUrl: null };
}

module.exports = {
  getOwnProfile,
  updateOwnProfile,
  updateOwnPreferences,
  setOwnAvatar,
  removeOwnAvatar,
  presentOwnProfile,
  normalizeNotificationPreferences,
  parseAvatarUrl,
  PROFILE_FIELDS,
};
