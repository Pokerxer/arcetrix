// Shared isometric layout for the live scene, first-frame capture and link anchors.
// World units: x/z on the floor, y up. The view is a true isometric projection
// (camera on the (1,1,1) diagonal), so the 2D fallback can use the formula below.

export type Vec3 = readonly [number, number, number];
export type LabelId = "core" | "website" | "pos" | "marketplace";

export interface Channel {
  id: Exclude<LabelId, "core">;
  position: Vec3;
}

export interface Label {
  id: LabelId;
  title: string;
  href: string;
  anchor: Vec3;
  placement: "above" | "below";
}

export const CORE = { size: 3.02, layers: 3, slab: 0.41, gap: 0.075 } as const;
export const PAD = { radius: 1.58, height: 0.20 } as const;
export const FLOOR_RINGS = [3.5, 6.2] as const;

export const CHANNELS: readonly Channel[] = [
  { id: "website", position: [-4.34, 0, -4.34] },
  { id: "pos", position: [-1.92, 0, 3.98] },
  { id: "marketplace", position: [3.98, 0, -1.92] },
];

export const SHOP_WINDOW = { width: 3.04, height: 1.98, y: 1.24, stripes: 9 } as const;
export const MARK = "M0 35 18 3h9L9 35zm15 0 10-18 5 9-5 9zm15-1 4-8 6 9H30z";

export const LABELS: readonly Label[] = [
  { id: "website", title: "Your website", href: "/websites/", anchor: [-4.34, 2.66, -4.34], placement: "above" },
  { id: "pos", title: "Shop POS", href: "/core/features/sell/#module-pos", anchor: [-.78, 0, 5.12], placement: "below" },
  { id: "core", title: "Arcetrix Core", href: "/core/", anchor: [1.7, 0, 1.7], placement: "below" },
  { id: "marketplace", title: "DrinksHarbour", href: "/drinksharbour/", anchor: [5.12, 0, -.78], placement: "below" },
];

/** Visible region in projected units; the stage uses the same aspect ratio. */
export const VIEW = { minX: -8.2, minY: -8.75, width: 16.4, height: 13.2 } as const;

/** Projected units → true screen units for the isometric camera (√(2/3)). */
export const ISO_SCALE = Math.sqrt(2 / 3);

/** Isometric projection: world point → 2D (x right, y down). */
export function project([x, y, z]: Vec3): [number, number] {
  return [0.866 * (x - z), 0.5 * (x + z) - y];
}

/** Projected point → percentage position inside the stage. */
export function toPercent([sx, sy]: [number, number]): [number, number] {
  return [((sx - VIEW.minX) / VIEW.width) * 100, ((sy - VIEW.minY) / VIEW.height) * 100];
}

/** Quadratic Bézier control points for the track from Core to a channel. */
export function trackControlPoints(channel: Channel): [Vec3, Vec3, Vec3] {
  const [x, , z] = channel.position;
  const length = Math.hypot(x, z);
  const dx = x / length;
  const dz = z / length;
  const y = 0.1;
  const start: Vec3 = [dx * 1.85, y, dz * 1.85];
  const end: Vec3 = [x - dx * PAD.radius, y, z - dz * PAD.radius];
  const bend = channel.id === "website" ? 2.3 : 1;
  const control: Vec3 = [(start[0] + end[0]) / 2 - dz * bend, y, (start[2] + end[2]) / 2 + dx * bend];
  return [start, control, end];
}

/** Point on a track at t ∈ [0,1] (0 = Core, 1 = channel). */
export function trackPoint(channel: Channel, t: number): Vec3 {
  const [a, b, c] = trackControlPoints(channel);
  const u = 1 - t;
  const at = (i: 0 | 1 | 2) => u * u * a[i] + 2 * u * t * b[i] + t * t * c[i];
  return [at(0), at(1), at(2)];
}

/**
 * Real CC0 models and lighting (Poly Haven), compressed with gltf-transform.
 * Sources and licence: public/models/CREDITS.md. Loaded by hero-scene.ts.
 */
export const ASSETS = {
  environment: "/hdri/monochrome-studio-03-512.hdr",
  register: "/models/cash-register.glb",
  bottles: "/models/wine-bottles.glb",
  parcel: "/models/cardboard-box.glb",
} as const;

/** Shop POS: a counter (hand-built) with the cash register model on top. */
export const COUNTER = { width: 2.16, height: 0.78, depth: 1.28 } as const;
export const REGISTER = { offset: [-0.31, -0.02], height: 1.15, turn: Math.PI / 4 } as const;

/** Order parcels (cardboard box model), longest side in world units. */
export const PARCEL_SIZE = 0.43;

/** Height of the tallest bottle; all bottles share one scale so their proportions stay real. */
export const BOTTLE_HEIGHT = 2.14;

/** Bottle node and offset from the centre of the presentation tray. */
export const BOTTLES = [
  { node: "wine_bottles_01_champagne", offset: [-0.45, -0.35] },
  { node: "wine_bottles_01_burgundy", offset: [0.3, -0.45] },
  { node: "wine_bottles_01_bordeaux", offset: [-0.5, 0.4] },
  { node: "wine_bottles_01_alsace", offset: [0.35, 0.3] },
] as const;

export const TONES = {
  core: "#28282f",
  line: "#706b70",
  track: "#c6bec0",
  pad: "#f9f8f7",
  accent: "#e02424",
  accentDark: "#b20202",
} as const;

export const ARIA_DESCRIPTION =
  "Diagram: orders from your website, the shop POS and DrinksHarbour flow into Arcetrix Core, and stock updates flow back out to each channel.";
