export const OCCASION_LABELS = {
  weddings: 'Weddings', corporate: 'Corporate events',
  'house-parties': 'House parties', gifting: 'Gifting', bulk: 'Bulk & case buying',
} as const;

export type OccasionId = keyof typeof OCCASION_LABELS;

/**
 * Every celebration the planners serve — the wizard dropdowns list this full
 * set. The five guide occasions above stay the deep-linked surfaces; the rest
 * share the general journey copy and are allowlisted to "other" in analytics.
 */
export const EXTENDED_OCCASION_LABELS = {
  ...OCCASION_LABELS,
  'traditional-wedding': 'Traditional wedding',
  engagement: 'Engagement party',
  birthday: 'Birthday party',
  anniversary: 'Anniversary',
  graduation: 'Graduation party',
  'baby-shower': 'Baby shower',
  'naming-ceremony': 'Naming ceremony',
  funeral: 'Funeral / memorial',
  religious: 'Religious event',
  festival: 'Festival / concert',
  'product-launch': 'Product launch',
  conference: 'Conference / seminar',
  other: 'Other celebration',
} as const;

export type ExtendedOccasionId = keyof typeof EXTENDED_OCCASION_LABELS;

export function isExtendedOccasion(id: string): boolean {
  return Object.hasOwn(EXTENDED_OCCASION_LABELS, id);
}

/** Suggested guest-profile defaults per occasion — applied when the type is chosen, always adjustable. */
export const OCCASION_PROFILES: Record<ExtendedOccasionId, { adultsPct: number; menPct: number; alcoholPct: number }> = {
  weddings: { adultsPct: 90, menPct: 50, alcoholPct: 60 },
  'traditional-wedding': { adultsPct: 95, menPct: 50, alcoholPct: 55 },
  engagement: { adultsPct: 95, menPct: 50, alcoholPct: 60 },
  corporate: { adultsPct: 100, menPct: 55, alcoholPct: 65 },
  conference: { adultsPct: 100, menPct: 55, alcoholPct: 50 },
  'product-launch': { adultsPct: 100, menPct: 55, alcoholPct: 60 },
  'house-parties': { adultsPct: 90, menPct: 55, alcoholPct: 75 },
  birthday: { adultsPct: 85, menPct: 50, alcoholPct: 70 },
  graduation: { adultsPct: 85, menPct: 50, alcoholPct: 70 },
  anniversary: { adultsPct: 95, menPct: 50, alcoholPct: 60 },
  'baby-shower': { adultsPct: 80, menPct: 30, alcoholPct: 30 },
  'naming-ceremony': { adultsPct: 75, menPct: 40, alcoholPct: 30 },
  funeral: { adultsPct: 95, menPct: 50, alcoholPct: 35 },
  religious: { adultsPct: 85, menPct: 45, alcoholPct: 25 },
  festival: { adultsPct: 90, menPct: 55, alcoholPct: 70 },
  gifting: { adultsPct: 90, menPct: 50, alcoholPct: 60 },
  bulk: { adultsPct: 95, menPct: 55, alcoholPct: 65 },
  other: { adultsPct: 90, menPct: 50, alcoholPct: 60 },
};

/** Profile defaults for an occasion id; unknown ids fall back to "other". */
export function occasionProfileFor(id: string): { adultsPct: number; menPct: number; alcoholPct: number } {
  return OCCASION_PROFILES[id as ExtendedOccasionId] ?? OCCASION_PROFILES.other;
}

/** Display label for any occasion id (falls back to the id itself). */
export function occasionLabel(id: string): string {
  return EXTENDED_OCCASION_LABELS[id as ExtendedOccasionId] ?? id;
}
export type OccasionBriefInput = { occasion: string; city: string; date: string; guests: string; budget: string; notes: string };
export type BriefErrors = Partial<Record<keyof OccasionBriefInput, string>>;
export type PreparedBrief = { ok: true; occasion: ExtendedOccasionId; message: string } | { ok: false; errors: BriefErrors };
export function nigeriaDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Prepare text only. No storage, tracking, network request or reservation. */
export function prepareOccasionBrief(input: OccasionBriefInput, today: string): PreparedBrief {
  const errors: BriefErrors = {};
  const city = input.city.trim().replace(/\s+/g, ' ');
  const guests = input.guests.trim();
  const budget = input.budget.trim();
  const notes = input.notes.trim();
  if (!isExtendedOccasion(input.occasion)) errors.occasion = 'Choose an occasion.';
  if (city.length < 2 || city.length > 80) errors.city = 'Enter a delivery city between 2 and 80 characters.';
  if (input.date) {
    const parsed = new Date(`${input.date}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input.date) errors.date = 'Enter a valid date.';
    else if (input.date < today) errors.date = 'Choose today or a future date.';
  }
  if (guests && (!/^\d+$/.test(guests) || !Number.isSafeInteger(Number(guests)) || Number(guests) < 1)) errors.guests = 'Enter a whole number of guests, at least 1.';
  if (budget && (!/^\d+(?:\.\d{1,2})?$/.test(budget) || !Number.isFinite(Number(budget)) || Number(budget) <= 0 || !Number.isSafeInteger(Math.round(Number(budget) * 100)))) errors.budget = 'Enter a positive budget in naira, with up to two decimal places.';
  if (notes.length > 500) errors.notes = 'Keep your note to 500 characters or fewer.';
  if (Object.keys(errors).length) return { ok: false, errors };

  const occasion = input.occasion as ExtendedOccasionId;
  const message = [
    'Hi DrinksHarbour, I would like help planning a drinks order.',
    `Occasion: ${occasionLabel(occasion)}`,
    `Delivery city: ${city}`,
    input.date ? `Preferred date: ${input.date}` : '',
    guests ? `Guests: ${Number(guests).toLocaleString('en-NG')}` : '',
    budget ? `Budget: NGN ${Number(budget).toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : '',
    notes ? `Notes: ${notes}` : '',
    'Please help me check suitable bottles, quantities, current prices, stock and delivery options.',
  ].filter(Boolean).join('\n');
  return { ok: true, occasion, message };
}
