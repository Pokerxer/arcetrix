// Quantities in packs, using the Size's own pack size (Size.unitsPerPack).
// "528" with 12 per pack → "44 packs"; "18" → "1 pack + 6". Nothing extra when
// the size has no real pack (missing, 0 or 1) or the quantity is under a pack.

/** Usable pack size, or null when the size is sold as single units only. */
export function packSizeOf(unitsPerPack: number | null | undefined): number | null {
  const n = Math.floor(Number(unitsPerPack) || 0);
  return n >= 2 ? n : null;
}

/** "44 packs" / "1 pack + 6"; null when there is no full pack to show. */
export function packsOf(
  units: number,
  unitsPerPack: number | null | undefined
): string | null {
  const size = packSizeOf(unitsPerPack);
  const qty = Math.floor(Number(units) || 0);
  if (!size || qty < size) return null;
  const packs = Math.floor(qty / size);
  const rest = qty % size;
  const head = `${packs.toLocaleString()} pack${packs === 1 ? '' : 's'}`;
  return rest ? `${head} + ${rest.toLocaleString()}` : head;
}

/** "528 · 44 packs", or plain "528" when there is no pack to show. */
export function unitsWithPacks(
  units: number,
  unitsPerPack: number | null | undefined
): string {
  const packs = packsOf(units, unitsPerPack);
  const plain = (Math.floor(Number(units) || 0)).toLocaleString();
  return packs ? `${plain} · ${packs}` : plain;
}
