/** Pack-listing parser for catalogue sizes: "12-Pack - 20cl", "Case of 12 - 20cl",
 * "6×75cl", "6 x 75cl", "Pack of 6", "pack-6". Returns the bottles-per-pack and
 * the per-bottle volume when the label states it. Unparseable labels → null. */
export interface PackListing { packSize: number; bottleMl?: number }

const VOLUME_FACTORS: Record<string, number> = { ml: 1, cl: 10, l: 1000 };

function bottleFromCapture(value: string | undefined, unit: string | undefined): number | undefined {
  if (!value || !unit) return undefined;
  const factor = VOLUME_FACTORS[unit.toLowerCase()];
  if (!factor) return undefined;
  const ml = Number(value) * factor;
  return Number.isFinite(ml) && ml > 0 ? ml : undefined;
}

export function parsePackListing(label: string): PackListing | null {
  const text = label.trim();
  if (!text) return null;
  // "6×75cl" / "6 x 75cl"
  const multi = text.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(ml|cl|l)\b/i);
  if (multi) {
    const bottleMl = bottleFromCapture(multi[2], multi[3]);
    const packSize = Number(multi[1]);
    if (packSize > 0) return { packSize, bottleMl };
  }
  // "Case of 12 - 20cl"
  const caseOf = text.match(/case\s+of\s+(\d+)\s*[-–]?\s*(\d+(?:\.\d+)?)?\s*(ml|cl|l)?/i);
  if (caseOf) {
    const packSize = Number(caseOf[1]);
    if (packSize > 0) return { packSize, bottleMl: bottleFromCapture(caseOf[2], caseOf[3]) };
  }
  // "12-Pack - 20cl" / "12 pack of 20cl"
  const packOf = text.match(/(\d+)\s*[-–]?\s*pack\b(?:\s*of)?\s*[-–]?\s*(\d+(?:\.\d+)?)?\s*(ml|cl|l)?/i);
  if (packOf) {
    const packSize = Number(packOf[1]);
    if (packSize > 0) return { packSize, bottleMl: bottleFromCapture(packOf[2], packOf[3]) };
  }
  // "Pack of 6" / "pack-6" (no bottle volume stated)
  const bare = text.match(/\bpack\s+of\s+(\d+)\b/i) ?? text.match(/\bpack[-_ ](\d+)\b/i);
  if (bare) {
    const packSize = Number(bare[1]);
    if (packSize > 0) return { packSize };
  }
  return null;
}
