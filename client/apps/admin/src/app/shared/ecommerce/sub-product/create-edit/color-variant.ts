// Industry color-variant inputs for non-beverage Size rows (apparel / shoes /
// electronics). Pure helpers colocated with the size form so the payload and
// the inputs stay in lock-step with server/models/Size.js:
// - colorName: free text, stored verbatim, maxlength 60 (user casing kept)
// - colorHexCode: #RRGGBB, uppercase-normalized (server trims+uppercases too)
export const COLOR_HEX_PATTERN = /^#[0-9A-F]{6}$/;

// The hex swatch input only produces full #rrggbb values; the companion text
// input allows half-typed values while the user is editing. Incomplete
// values are treated as "not set here yet" and never block the save — the
// hex input + swatch make a complete valid value trivial to enter.
export const normalizeColorHexInput = (
  value: string | null | undefined
): string => {
  if (typeof value !== 'string') return '';
  // Keep only hex-ish characters, ensure the leading '#', uppercase.
  const hexChars = value.replace(/[^#0-9a-fA-F]/g, '');
  const withHash = hexChars.startsWith('#') ? hexChars : `#${hexChars}`;
  return withHash.toUpperCase().slice(0, 7);
};

export const isCompleteColorHex = (value: string | null | undefined): boolean =>
  typeof value === 'string' && COLOR_HEX_PATTERN.test(value);

export const COLOR_NAME_MAX_LENGTH = 60;

// ── Business-aware colour presets ───────────────────────────────────────────
// One click fills BOTH the colour name and its swatch, in the vocabulary the
// tenant's trade uses (a fashion shop says Navy, a cosmetics shop sells
// shades, electronics sells finishes). Hex values are approximations a seller
// can still fine-tune in the swatch input.
export type ColorPreset = { name: string; hex: string };

const P = (name: string, hex: string): ColorPreset => ({ name, hex });

const FASHION: ColorPreset[] = [
  P('Black', '#000000'), P('White', '#FFFFFF'), P('Navy', '#1F2A44'),
  P('Grey', '#808080'), P('Beige', '#D9C8A9'), P('Brown', '#6B4423'),
  P('Red', '#C81E1E'), P('Green', '#2E7D32'), P('Blue', '#1E5AC8'),
  P('Pink', '#E991B5'), P('Yellow', '#F2C230'), P('Purple', '#6A3D9A'),
];
const BEAUTY: ColorPreset[] = [
  P('Ivory', '#F3E5C8'), P('Nude', '#E3BC9A'), P('Warm Beige', '#D9B38C'),
  P('Caramel', '#B7814A'), P('Mocha', '#7B5136'), P('Espresso', '#3E2A1E'),
  P('Ruby', '#9B111E'), P('Coral', '#F27E63'), P('Rose', '#E8A0A8'),
  P('Berry', '#7A1F4B'), P('Clear', '#F5F5F5'),
];
const ELECTRONICS: ColorPreset[] = [
  P('Black', '#000000'), P('White', '#FFFFFF'), P('Silver', '#C0C0C0'),
  P('Space Grey', '#4A4A4F'), P('Graphite', '#383838'), P('Gold', '#D4AF37'),
  P('Rose Gold', '#B76E79'), P('Midnight', '#1C2233'), P('Blue', '#1E5AC8'),
  P('Green', '#2E7D32'),
];
const HOME: ColorPreset[] = [
  P('White', '#FFFFFF'), P('Black', '#000000'), P('Oak', '#C8A165'),
  P('Walnut', '#5C4033'), P('Grey', '#808080'), P('Beige', '#D9C8A9'),
  P('Brass', '#B5A642'), P('Chrome', '#DBE4EB'), P('Sage', '#9CAF88'),
  P('Navy', '#1F2A44'), P('Terracotta', '#C65D3B'),
];

const PRESETS: Record<string, ColorPreset[]> = {
  fashion: FASHION,
  beauty: BEAUTY,
  electronics: ELECTRONICS,
  home: HOME,
  hospitality: HOME,
};

export const colorPresetsFor = (business: string): ColorPreset[] =>
  PRESETS[business] ?? FASHION;

export const colorNamePlaceholder = (business: string): string =>
  ({
    beauty: 'e.g., 220 Warm Beige',
    electronics: 'e.g., Space Grey',
    home: 'e.g., Walnut',
    hospitality: 'e.g., Brushed Brass',
  } as Record<string, string>)[business] ?? 'e.g., Navy Blue';

const ALL_PRESETS = [...FASHION, ...BEAUTY, ...ELECTRONICS, ...HOME];

/** A swatch for a typed colour name, preferring this business's palette. */
export const suggestColorHex = (
  name: string | null | undefined,
  business = ''
): string | undefined => {
  const key = (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return undefined;
  const match = (list: ColorPreset[]) =>
    list.find((preset) => preset.name.toLowerCase() === key)?.hex;
  return match(colorPresetsFor(business)) ?? match(ALL_PRESETS);
};
