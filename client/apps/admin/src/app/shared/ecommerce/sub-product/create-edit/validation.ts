export interface SizeRowLike {
  size?: string | null;
  colorName?: string | null;
  optionName?: string | null;
}

export const MISSING_SIZE_MSG = (count: number): string =>
  `${count} size variant(s) are missing a size selection`;

export const DUPLICATE_SIZE_MSG = (value: string): string =>
  `Duplicate size value "${value}". Each size value can only appear once per product.`;

export const DUPLICATE_VARIANT_MSG = (value: string): string =>
  `Duplicate variant "${value}". Give each row a different colour or option, or remove the extra row.`;

const norm = (value?: string | null) => String(value ?? '').trim().toLowerCase();

/**
 * Validate size rows before saving a sub-product.
 *
 * A variant's identity is size + colour + option (mirrors the server's
 * `variantIdentity` in server/utils/retailVariantIdentity.js), so "M · Red"
 * and "M · Blue" are two valid rows; only an exact repeat is a duplicate.
 *
 * When `sellWithoutSizeVariants` is true the size rows stay in the form,
 * hidden and restorable, so they must NEVER block a save — returns [].
 */
export function validateSizeVariants(
  sizes: SizeRowLike[] | undefined,
  sellWithoutSizeVariants: boolean
): string[] {
  if (sellWithoutSizeVariants) return [];
  const rows = sizes || [];
  const errors: string[] = [];

  const missingCount = rows.filter(
    (s) => !s.size || s.size.trim() === ''
  ).length;
  if (missingCount > 0) errors.push(MISSING_SIZE_MSG(missingCount));

  const seen = new Set<string>();
  for (const s of rows) {
    if (!s.size) continue;
    const key = JSON.stringify([norm(s.size), norm(s.colorName), norm(s.optionName)]);
    if (!seen.has(key)) {
      seen.add(key);
      continue;
    }
    const extras = [s.colorName, s.optionName].map((v) => v?.trim()).filter(Boolean);
    errors.push(
      extras.length
        ? DUPLICATE_VARIANT_MSG([String(s.size).trim(), ...extras].join(' · '))
        : DUPLICATE_SIZE_MSG(String(s.size))
    );
  }

  return errors;
}
