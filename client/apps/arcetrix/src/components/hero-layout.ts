// Shared layout for the hero diagram. The WebGL scene (hero-scene.ts), the static
// fallback drawing (HeroPoster.tsx) and the HTML labels all read positions from here,
// so the three stay aligned. Design notes: context/hero-design.md.
//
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
  note: string;
  anchor: Vec3;
  placement: "above" | "below";
}

export const CORE = { size: 2.6, layers: 4, slab: 0.26, gap: 0.06 } as const;
export const PAD = { radius: 1.25, height: 0.06 } as const;
export const FLOOR_RINGS = [3.5, 6.4] as const;

export const CHANNELS: readonly Channel[] = [
  { id: "website", position: [-4.3, 0, -4.3] },
  { id: "pos", position: [-1.4, 0, 4.9] },
  { id: "marketplace", position: [4.9, 0, -1.4] },
];

export const LABELS: readonly Label[] = [
  { id: "core", title: "Arcetrix Core", note: "Behind the scenes", anchor: [1.75, 0, 1.75], placement: "below" },
  { id: "website", title: "Your website", note: "Your brand", anchor: [-4.3, 2.55, -4.3], placement: "above" },
  { id: "pos", title: "Shop POS", note: "In store", anchor: [-1.4, 1.65, 4.9], placement: "above" },
  { id: "marketplace", title: "DrinksHarbour", note: "Marketplace", anchor: [4.9, 2.05, -1.4], placement: "above" },
];

/** Visible region in projected units; the stage uses the same aspect ratio. */
export const VIEW = { minX: -8.2, minY: -8.4, width: 16.4, height: 13.2 } as const;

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
  const y = 0.05;
  const start: Vec3 = [dx * 2.05, y, dz * 2.05];
  const end: Vec3 = [x - dx * 1.45, y, z - dz * 1.45];
  const bend = 0.85;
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
export const COUNTER = { width: 1.7, height: 0.75, depth: 1 } as const;
export const REGISTER = { offset: [0.05, -0.05], height: 0.85, turn: Math.PI / 4 } as const;

/** Order parcels (cardboard box model), longest side in world units. */
export const PARCEL_SIZE = 0.36;

/** Height of the tallest bottle; all bottles share one scale so their proportions stay real. */
export const BOTTLE_HEIGHT = 1.7;

/**
 * Bottles on the DrinksHarbour pad: model node, offset from pad centre, and the colour
 * the fallback drawing uses for it. Front of the view is +x/+z.
 */
export const BOTTLES = [
  { node: "wine_bottles_01_champagne", offset: [-0.45, -0.35], tone: "ink" },
  { node: "wine_bottles_01_burgundy", offset: [0.3, -0.45], tone: "ink" },
  { node: "wine_bottles_01_bordeaux", offset: [-0.5, 0.4], tone: "orange" },
  { node: "wine_bottles_01_alsace", offset: [0.35, 0.3], tone: "paper" },
] as const;

/** Bottle silhouette as (radius, height) pairs, for the fallback drawing only. */
export const BOTTLE_PROFILE: readonly (readonly [number, number])[] = [
  [0, 0], [0.2, 0], [0.22, 0.04], [0.22, 0.98], [0.17, 1.15], [0.08, 1.3],
  [0.075, 1.62], [0.09, 1.66], [0.09, 1.7], [0, 1.7],
];

/**
 * Colours shared by the scene and the fallback (match --ink / --paper / --accent).
 * The hero sits on the Core-red band (context/theme.md), so lines, rings and stock dots are
 * light, Core is a deep maroon block so it reads against the red, and the lit seams are pale pink.
 */
export const TONES = {
  ink: "#5e0101",
  core: "#3d0000",
  line: "#fee2e2",
  track: "#f1a7a7",
  inkSoft: "#7a0a0a",
  paper: "#ffffff",
  pad: "#e3e3e3",
  accent: "#fca5a5",
  accentLight: "#fecaca",
  accentDark: "#f87171",
} as const;

export const ARIA_DESCRIPTION =
  "Diagram: orders from your website, the shop POS and DrinksHarbour flow into Arcetrix Core, and stock updates flow back out to each channel.";
