/**
 * Bottle-volume extraction from a size variant.
 *
 * Sizes carry their volume in different shapes depending on the pipeline that
 * produced them: the detail endpoint projects `volumeMl` off `Size.volumeMl`,
 * older card projections expose `Size.volume`, and some rows only carry the
 * human label ("70cl", "1.5L", "can-440ml"). The default-variant and
 * advertised-price rules need ONE comparable number, so this module is the
 * single parser both import.
 */

export interface SizeVolumeInput {
  volumeMl?: number | null;
  volume?: number | null;
  size?: string | null;
  displayName?: string | null;
}

/** Parse a volume out of a size label: "70cl", "1.5L", "can-440ml", "750 ml". */
export function volumeFromLabel(label: string | null | undefined): number | null {
  if (!label) return null;
  const match = /([\d.]+)\s*(ml|cl|l\b|ltr|litre|liter)/i.exec(String(label));
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2].toLowerCase();
  if (unit === 'cl') return value * 10;
  if (unit === 'ml') return value;
  // "1.5L", "1 L", "1.5ltr", "1 litre"
  return value * 1000;
}

/**
 * The comparable volume in ml for a size row, or null when the row carries no
 * usable volume (e.g. "pack-6", "venue_serving" with no ml).
 */
export function sizeVolumeMl(size: SizeVolumeInput | null | undefined): number | null {
  if (!size) return null;
  if (typeof size.volumeMl === 'number' && size.volumeMl > 0) return size.volumeMl;
  if (typeof size.volume === 'number' && size.volume > 0) return size.volume;
  return volumeFromLabel(size.size) ?? volumeFromLabel(size.displayName);
}
