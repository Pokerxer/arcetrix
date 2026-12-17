// Static isometric drawing of the hero diagram. Shown before WebGL loads, when it is
// unavailable, and as the server-rendered image. Built from hero-layout.ts so it lines
// up with the 3D scene and the labels.
import type { SVGProps } from "react";
import {
  BOTTLE_PROFILE, BOTTLES, CHANNELS, CORE, COUNTER, FLOOR_RINGS, PAD, REGISTER, TONES, VIEW,
  project, trackPoint, type Channel, type Vec3,
} from "./hero-layout";

const SHADE = {
  ink: { top: "#3a3232", left: "#241e1e", right: TONES.core },
  paper: { top: "#ffffff", left: "#f3f4f6", right: "#dcdee4" },
  orange: { top: TONES.accentLight, left: TONES.accent, right: TONES.accentDark },
} as const;
type Shade = keyof typeof SHADE;

const pt = (p: Vec3) => project(p).map(n => n.toFixed(3)).join(",");
const poly = (points: Vec3[]) => points.map(pt).join(" ");
const at = (id: Channel["id"]) => CHANNELS.find(c => c.id === id)!.position;

function IsoBox({ c, a, y, shade }: { c: [number, number]; a: [number, number]; y: [number, number]; shade: Shade }) {
  const [cx, cz] = c, [ax, az] = a, [y0, y1] = y, s = SHADE[shade];
  return <g>
    <polygon fill={s.left} points={poly([[cx - ax, y0, cz + az], [cx + ax, y0, cz + az], [cx + ax, y1, cz + az], [cx - ax, y1, cz + az]])}/>
    <polygon fill={s.right} points={poly([[cx + ax, y0, cz - az], [cx + ax, y1, cz - az], [cx + ax, y1, cz + az], [cx + ax, y0, cz + az]])}/>
    <polygon fill={s.top} points={poly([[cx - ax, y1, cz - az], [cx + ax, y1, cz - az], [cx + ax, y1, cz + az], [cx - ax, y1, cz + az]])}/>
  </g>;
}

/** Rectangle on a plane facing the viewer (local u across, y up), anchored at a floor point. */
function Facing({ base, u, y, w, h, fill }: { base: Vec3; u: number; y: number; w: number; h: number; fill: string }) {
  const [sx, sy] = project(base);
  const k = 1.2247; // horizontal scale of a viewer-facing plane
  return <rect x={sx + (u - w / 2) * k} y={sy - y - h / 2} width={w * k} height={h} fill={fill}/>;
}

function FloorCircle({ center, r, ...rest }: { center: Vec3; r: number } & SVGProps<SVGEllipseElement>) {
  const [cx, cy] = project(center);
  return <ellipse cx={cx} cy={cy} rx={r * 1.2247} ry={r * 0.7071} {...rest}/>;
}

function Bottle({ base, tone }: { base: Vec3; tone: Shade }) {
  const scale = 1;
  const [sx, sy] = project(base);
  const k = 1.2247 * scale;
  const right = BOTTLE_PROFILE.map(([r, h]) => `${(sx + r * k).toFixed(3)},${(sy - h * scale).toFixed(3)}`);
  const left = [...BOTTLE_PROFILE].reverse().map(([r, h]) => `${(sx - r * k).toFixed(3)},${(sy - h * scale).toFixed(3)}`);
  const s = SHADE[tone];
  return <g>
    <ellipse cx={sx} cy={sy} rx={0.22 * k} ry={0.22 * 0.7071 * scale} fill={s.right}/>
    <polygon points={[...right, ...left].join(" ")} fill={s.left}/>
    <rect x={sx - 0.17 * k} y={sy - 0.85 * scale} width={0.34 * k} height={0.42 * scale} fill={SHADE.paper.top} opacity={0.9}/>
    <rect x={sx + 0.08 * k} y={sy - 1.1 * scale} width={0.06 * k} height={0.9 * scale} fill="#ffffff" opacity={0.35}/>
  </g>;
}

export default function HeroPoster({ className }: { className?: string }) {
  const pitch = CORE.slab + CORE.gap;
  const half = CORE.size / 2;
  const website = at("website");
  const shop = at("pos");
  const market = at("marketplace");
  const till: [number, number] = [shop[0] + REGISTER.offset[0], shop[2] + REGISTER.offset[1]];
  const top = PAD.height + COUNTER.height + 0.03;

  return <svg className={className} viewBox={`${VIEW.minX} ${VIEW.minY} ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
    {FLOOR_RINGS.map(r => <FloorCircle key={r} center={[0, 0, 0]} r={r} fill="none" stroke={TONES.line} strokeOpacity={0.14} strokeWidth={0.028}/>)}
    {CHANNELS.map(c => <FloorCircle key={c.id} center={c.position} r={PAD.radius} fill={TONES.pad}/>)}
    {CHANNELS.map(c => <polyline key={c.id} fill="none" stroke={TONES.track} strokeWidth={0.05}
      points={Array.from({ length: 41 }, (_, i) => pt(trackPoint(c, i / 40))).join(" ")}/>)}
    {CHANNELS.map((c, i) => {
      const [ox, , oz] = trackPoint(c, 0.62 - i * 0.12);
      const [dx, dy] = project(trackPoint(c, 0.3 + i * 0.1));
      return <g key={c.id}>
        <circle cx={dx} cy={dy - 0.14} r={0.09} fill={TONES.line}/>
        <IsoBox c={[ox, oz]} a={[0.15, 0.15]} y={[0.1, 0.4]} shade="orange"/>
      </g>;
    })}

    {/* Your website */}
    <Facing base={website} u={0.04} y={1.51} w={2.6} h={1.8} fill="#d9dbe1"/>
    <Facing base={website} u={0} y={1.55} w={2.6} h={1.8} fill={SHADE.paper.left}/>
    <Facing base={website} u={0} y={2.28} w={2.48} h={0.2} fill={TONES.ink}/>
    <Facing base={website} u={-0.6} y={1.72} w={1.05} h={0.62} fill={TONES.accent}/>
    {[0, 1, 2].map(i => <Facing key={`l${i}`} base={website} u={0.62} y={1.92 - i * 0.18} w={0.9} h={0.06} fill={TONES.ink}/>)}
    {[0, 1, 2].map(i => <Facing key={`t${i}`} base={website} u={-0.82 + i * 0.82} y={1.03} w={0.66} h={0.34} fill={TONES.pad}/>)}

    {/* Arcetrix Core */}
    {Array.from({ length: CORE.layers }, (_, i) => <g key={i}>
      <IsoBox c={[0, 0]} a={[half, half]} y={[i * pitch, i * pitch + CORE.slab]} shade="ink"/>
      {i < CORE.layers - 1 && <IsoBox c={[0, 0]} a={[half - 0.07, half - 0.07]} y={[i * pitch + CORE.slab, (i + 1) * pitch]} shade="orange"/>}
    </g>)}

    {/* Shop POS */}
    <IsoBox c={[shop[0], shop[2]]} a={[COUNTER.width / 2, COUNTER.depth / 2]} y={[PAD.height, PAD.height + COUNTER.height]} shade="paper"/>
    <IsoBox c={[shop[0], shop[2]]} a={[COUNTER.width / 2 + 0.02, COUNTER.depth / 2 + 0.02]} y={[PAD.height + COUNTER.height - 0.03, top]} shade="ink"/>
    <IsoBox c={till} a={[0.3, 0.3]} y={[top, top + 0.3]} shade="ink"/>
    <IsoBox c={[till[0] - 0.08, till[1] - 0.08]} a={[0.22, 0.22]} y={[top + 0.3, top + REGISTER.height]} shade="paper"/>

    {/* DrinksHarbour */}
    {[...BOTTLES].sort((a, b) => a.offset[0] + a.offset[1] - (b.offset[0] + b.offset[1])).map(b =>
      <Bottle key={b.node} base={[market[0] + b.offset[0], PAD.height, market[2] + b.offset[1]]} tone={b.tone}/>)}
  </svg>;
}
