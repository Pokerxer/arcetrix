// services/delivery/parcelWeight.js
//
// Derives parcel weight for interstate delivery pricing from the cart's size
// variants (e.g. 20cl / 70cl / 450cl bottles). Precedence per size doc:
//   1. shippingWeight  — tenant-entered, includes packaging (grams)
//   2. weightGrams     — content weight (dry goods), + packaging allowance
//   3. volumeMl        — liquid grams (1 g/ml) + tare by container type
//   4. size code parse — '70cl', '750ml', '1L', '500g', 'pack-6', 'case-12'
// Weights are estimates for quoting only; the carrier weighs at dispatch.

const DEFAULT_UNIT_GRAMS = 350; // fallback when nothing is measurable
const MIN_PARCEL_GRAMS = 500;   // a parcel is never quoted lighter than this
const VOLUMETRIC_DIVISOR_CM3_PER_KG = 5000; // Same convention as the Shipping model

// Glass tare by filled volume (bottles: liquid + glass).
const GLASS_TARE = [
  { maxMl: 50,    g: 120 },
  { maxMl: 75,    g: 200 },
  { maxMl: 100,   g: 260 },
  { maxMl: 150,   g: 300 },
  { maxMl: 200,   g: 350 },
  { maxMl: 330,   g: 420 },  // beer bottle / can tier
  { maxMl: 500,   g: 480 },
  { maxMl: 750,   g: 580 },
  { maxMl: 1000,  g: 700 },
  { maxMl: 1500,  g: 1100 },
  { maxMl: 2000,  g: 1400 },
  { maxMl: 3000,  g: 2200 },
  { maxMl: 4500,  g: 3200 },
  { maxMl: 6000,  g: 4200 },
  { maxMl: 9000,  g: 6000 },
  { maxMl: 20000, g: 12000 },
];
const GLASS_TARE_FALLBACK = ml => Math.min(700, Math.round(ml * 0.4));

const CAN_TARE = 40;   // per can
const PLASTIC_TARE = 60; // PET bottle / tetra pak

function tareFor(volumeMl, packaging) {
  const type = String(packaging || '').toLowerCase();
  if (type.includes('can')) return CAN_TARE;
  if (type.includes('plastic') || type.includes('tetra') || type.includes('pouch')) return PLASTIC_TARE;
  if (type.includes('keg') || type.includes('barrel')) return Math.max(3_000, Math.round(volumeMl * 0.08));
  const tier = GLASS_TARE.find(t => volumeMl <= t.maxMl);
  return tier ? tier.g : GLASS_TARE_FALLBACK(volumeMl);
}

// '70cl' → 700ml, '750ml' → 750, '1L' → 1000, '500g' → grams path, 'pack-6' → 6
function parseSizeCode(code) {
  const raw = String(code || '').trim().toLowerCase();
  const pack = raw.match(/^(?:pack|case)-(\d+)$/);
  if (pack) return { kind: 'pack', units: parseInt(pack[1], 10) };
  const measure = raw.match(/^([\d.]+)\s*(cl|ml|l|kg|g|lb|oz)$/);
  if (!measure) return { kind: 'unknown', units: 1 };
  const value = parseFloat(measure[1]);
  const unit = measure[2];
  if (unit === 'cl') return { kind: 'volume_ml', ml: value * 10 };
  if (unit === 'ml') return { kind: 'volume_ml', ml: value };
  if (unit === 'l') return { kind: 'volume_ml', ml: value * 1000 };
  if (unit === 'g') return { kind: 'weight_g', grams: value };
  if (unit === 'kg') return { kind: 'weight_g', grams: value * 1000 };
  if (unit === 'lb') return { kind: 'weight_g', grams: value * 453.6 };
  if (unit === 'oz') return { kind: 'weight_g', grams: value * 28.35 };
  return { kind: 'unknown', units: 1 };
}

function dryGoodsPackaging(grams) {
  return grams > 0 ? 60 : 0; // small pouch/bag allowance
}

/**
 * Estimated shipping weight of ONE unit of a size variant, in grams.
 * @param {object} [size] - Size document projection (plain object ok)
 */
function unitWeightGrams(size = {}) {
  if (size.shippingWeight > 0) return size.shippingWeight;

  const parsed = parseSizeCode(size.size);
  const unitsPerPack = size.unitsPerPack > 1 ? size.unitsPerPack
    : parsed.kind === 'pack' ? parsed.units : 1;

  if (size.weightGrams > 0) return Math.round((size.weightGrams + dryGoodsPackaging(size.weightGrams)) * unitsPerPack);

  const volumeMl = size.volumeMl > 0 ? size.volumeMl
    : parsed.kind === 'volume_ml' ? parsed.ml : 0;

  if (volumeMl > 0) {
    const tare = tareFor(volumeMl, size.packaging?.type || size.packaging);
    return Math.round((volumeMl + tare) * unitsPerPack);
  }

  const base = parsed.kind === 'weight_g' ? parsed.grams + 60 : DEFAULT_UNIT_GRAMS;
  return Math.round(base * unitsPerPack);
}

/**
 * Physical and chargeable weight for a seller's parcel. Stored dimensions
 * describe one selling unit (including a whole pack when the unit is a pack).
 * Adding their volumes estimates the parcel cube before final carrier packing.
 * @param {Array<{quantity:number, size?:object}>} lines
 * @returns {{ grams:number, weightKg:number, chargeableGrams:number }}
 */
function cartWeightKg(lines = []) {
  const grams = Math.max(MIN_PARCEL_GRAMS, Math.round(lines.reduce(
    (sum, line) => sum + Math.max(1, line.quantity) * unitWeightGrams(line.size),
    0,
  )));
  let volumeCm3 = 0;
  for (const { quantity, size } of lines) {
    const { length, width, height } = size?.dimensions || {};
    if ([length, width, height].every(value => Number.isFinite(value) && value > 0)) {
      const unitVolume = length * width * height;
      if (Number.isFinite(unitVolume)) volumeCm3 += quantity * unitVolume;
    }
  }
  const chargeableGrams = Math.max(grams, volumeCm3 * (1000 / VOLUMETRIC_DIVISOR_CM3_PER_KG));
  return { grams, weightKg: Math.round((grams / 1000) * 100) / 100, chargeableGrams };
}

module.exports = { unitWeightGrams, cartWeightKg, parseSizeCode, MIN_PARCEL_GRAMS, DEFAULT_UNIT_GRAMS };
