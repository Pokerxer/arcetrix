import { CONSENT_CHANGE_EVENT, CONSENT_STORAGE_KEY, hasConsent, SHOP_INTERESTS_STORAGE_KEY } from './consent';

type TaxonomyValue = string | { _id?: string; slug?: string } | null;
type Taxonomy = {
  type?: string;
  subType?: string;
  category?: TaxonomyValue;
  subCategory?: TaxonomyValue;
  brand?: TaxonomyValue;
};
export type InterestEvent = { source: 'view' | 'search'; keys: string[]; timestamp: number };
type AccountInterestChange = { action: 'record'; event: InterestEvent } | { action: 'clear-searches' };
let accountSink: ((change: AccountInterestChange) => void) | undefined;

export function setShopInterestAccountSink(sink: NonNullable<typeof accountSink>) {
  accountSink = sink;
  return () => { if (accountSink === sink) accountSink = undefined; };
}

const CHANGE_EVENT = 'dh:shop-interests';
const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = 30 * DAY_MS;
const MAX_EVENTS = 16;
const MAX_KEYS = 12;
const MAX_INTEREST_WEIGHT = 36;
const VALUE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const KEY_PATTERN = /^(subcategory|category|subtype|type|brand):[a-z0-9][a-z0-9_-]{0,63}$/;

function taxonomyKey(prefix: string, value: TaxonomyValue | undefined) {
  const key = typeof value === 'string' ? value : value?.slug || value?._id;
  const normalized = typeof key === 'string' ? key.toLowerCase() : '';
  return VALUE_PATTERN.test(normalized) ? [`${prefix}:${normalized}`] : [];
}

function keysFor(product: Taxonomy) {
  return [
    ...taxonomyKey('subcategory', product.subCategory),
    ...taxonomyKey('category', product.category),
    ...taxonomyKey('subtype', typeof product.subType === 'string' ? product.subType.trim().replace(/[ -]/g, '_') : undefined),
    ...taxonomyKey('type', product.type),
    ...taxonomyKey('brand', product.brand),
  ];
}

export function readDeviceShopInterests(now = Date.now()): InterestEvent[] {
  if (!hasConsent('preference')) return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SHOP_INTERESTS_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((event): event is InterestEvent =>
      (event?.source === 'search' || event?.source === 'view') &&
      Number.isFinite(event.timestamp) && event.timestamp <= now && now - event.timestamp < RETENTION_MS &&
      Array.isArray(event.keys) && event.keys.length <= MAX_KEYS &&
      event.keys.every((key: unknown) => typeof key === 'string' && KEY_PATTERN.test(key)),
    ).slice(0, MAX_EVENTS);
  } catch {
    return [];
  }
}

function writeEvents(events: InterestEvent[]) {
  try {
    if (events.length) localStorage.setItem(SHOP_INTERESTS_STORAGE_KEY, JSON.stringify(events));
    else localStorage.removeItem(SHOP_INTERESTS_STORAGE_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch { /* blocked storage must not affect browsing */ }
}

function record(source: InterestEvent['source'], keys: string[]) {
  if (!keys.length) return;
  const newKeys = [...new Set(keys)].slice(0, MAX_KEYS);
  const event = { source, keys: newKeys, timestamp: Date.now() };
  if (accountSink) { accountSink({ action: 'record', event }); return; }
  if (!hasConsent('preference')) return;
  const events = readDeviceShopInterests();
  const matching = (event: InterestEvent) => event.source === source && String(event.keys) === String(newKeys);
  writeEvents([event, ...events.filter(event => !matching(event))].slice(0, MAX_EVENTS));
}

export function recordShopProductView(product: Taxonomy) {
  record('view', keysFor(product));
}

export function recordShopSearch(query: string, products: readonly Taxonomy[], filters?: Taxonomy) {
  if (!query.trim() || !products.length) return;
  record('search', [...keysFor(filters ?? {}), ...products.slice(0, 3).flatMap(keysFor)]);
}

export function clearShopSearchInterests() {
  accountSink?.({ action: 'clear-searches' });
  if (!hasConsent('preference')) return;
  writeEvents(readDeviceShopInterests().filter(event => event.source !== 'search'));
}

export function readShopInterestSnapshot(): string {
  return scoreShopInterests(readDeviceShopInterests());
}

export function scoreShopInterests(events: InterestEvent[], now = Date.now()): string {
  const strengths = new Map<string, number>();
  for (const event of events) {
    const age = now - event.timestamp;
    if (age < 0 || age >= RETENTION_MS) continue;
    const freshness = age < 7 * DAY_MS ? 4 : age < 14 * DAY_MS ? 2 : 1;
    const contribution = freshness * (event.source === 'view' ? 3 : 2);
    for (const key of new Set(event.keys)) {
      strengths.set(key, Math.min(MAX_INTEREST_WEIGHT, (strengths.get(key) ?? 0) + contribution));
    }
  }

  // Equal scores keep the newest event's keys first when selecting the profile.
  return JSON.stringify([...strengths].sort((a, b) => b[1] - a[1]).slice(0, MAX_KEYS));
}

export function subscribeShopInterests(notify: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CONSENT_STORAGE_KEY || event.key === SHOP_INTERESTS_STORAGE_KEY) notify();
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, notify);
  window.addEventListener(CHANGE_EVENT, notify);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, notify);
    window.removeEventListener(CHANGE_EVENT, notify);
    window.removeEventListener('storage', onStorage);
  };
}
