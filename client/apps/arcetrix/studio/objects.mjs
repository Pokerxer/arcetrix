import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MARK } from "../src/components/hero-layout.ts";

export const ink = "#25242b",
  silver = "#bfbfc4",
  red = "#bf1019",
  gold = "#dba65b",
  paper = "#faf6ef";
export function group(parent, x = 0, y = 0, z = 0, turn = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  g.rotation.y = turn;
  return g;
}
export function mesh(parent, shape, color, x, y, z) {
  const material = color.isMaterial
    ? color
    : new T.MeshStandardMaterial({
        color,
        metalness: [silver, gold].includes(color) ? 0.67 : 0.12,
        roughness: color === ink ? 0.3 : 0.43,
      });
  const m = new T.Mesh(shape, material);
  parent.add(m);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export function box(p, c, w, h, d, x, y, z, r = 0.04) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z);
}
export function disk(p, c, r, h, x, y, z) {
  return mesh(p, new T.CylinderGeometry(r, r, h, 96), c, x, y, z);
}
export function tube(p, c, r, points) {
  const curve = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)));
  return mesh(p, new T.TubeGeometry(curve, 36, r, 10, false), c, 0, 0, 0);
}
export function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"));
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function graphic(p, map, w, h, x, y, z) {
  const m = mesh(
    p,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      transparent: true,
      map,
      toneMapped: false,
    }),
    x,
    y,
    z,
  );
  m.castShadow = m.receiveShadow = false;
  return m;
}
const shade = texture(256, 256, (ctx) => {
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "#23142594");
  g.addColorStop(0.58, "#23142535");
  g.addColorStop(1, "#23142500");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
});
export function contact(p, w, d, x = 0, z = 0, y = 0.008) {
  const m = graphic(p, shade, w, d, x, y, z);
  m.rotation.x = -Math.PI / 2;
  m.material.depthWrite = false;
  m.renderOrder = -2;
}
export function logo(p, x, y, z, size) {
  const map = texture(256, 256, (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.translate(8, 14);
    ctx.scale(6, 6);
    ctx.fill(new Path2D(MARK));
  });
  return graphic(p, map, size, size, x, y, z);
}
export function bag(parent, x, z, angle, scale = 1) {
  const g = group(parent, x, 0, z, angle);
  g.scale.setScalar(scale);
  contact(g, 2.7, 1.7);
  for (const a of [-1, 1]) {
    box(g, red, 1.65, 1.89, 0.045, 0, 0.95, 0.4 * a, 0.01);
    box(g, "#9b1018", 0.04, 1.87, 0.78, 0.795 * a, 0.94, 0, 0.01);
    tube(g, "#f3d5ae", 0.032, [
      [-0.38, 1.8, a * 0.417],
      [-0.3, 2.29, a * 0.4],
      [0, 2.46, a * 0.38],
      [0.3, 2.29, a * 0.4],
      [0.38, 1.8, a * 0.417],
    ]);
    for (const b of [-1, 1]) mesh(g, new T.SphereGeometry(0.055), gold, 0.38 * b, 1.82, 0.415 * a);
  }
  logo(g, 0, 0.97, 0.427, 0.75);
}
export function carton(parent, x, y, z, turn, scale = 1) {
  const p = group(parent, x, y, z, turn);
  p.scale.setScalar(scale);
  box(p, "#ce9862", 1.52, 1.13, 1.27, 0, 0.565, 0, 0.035);
  box(p, "#ad7041", 0.29, 1.02, 1.282, 0, 0.64, 0, 0.018);
  box(p, "#e0b280", 0.26, 1.05, 1.296, 0, 0.62, 0, 0.01);
  box(p, "#a17449", 0.014, 0.02, 1.26, 0, 1.144, 0);
  const label = texture(320, 180, (ctx) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = ink;
    ctx.font = "bold 36px Arial";
    ctx.fillText("ARCETRIX", 22, 52);
    for (let i = 0; i < 41; i++) ctx.fillRect(22 + i * 6.6, 77, 2 + ((i * 7) % 4), 77);
  });
  graphic(p, label, 0.56, 0.31, -0.41, 0.64, 0.642);
  contact(p, 2.6, 2.4);
}
export function monitor(g, map, w, h) {
  const screen = group(g, 0, h / 2 + 1.02, 0);
  screen.rotation.x = -0.15;
  box(screen, silver, w + 0.3, h + 0.3, 0.22, 0, 0, 0, 0.12);
  box(screen, ink, w + 0.26, h + 0.26, 0.17, 0, 0, 0.052, 0.085);
  graphic(screen, map, w, h, 0, 0, 0.14);
  box(g, silver, 1.04, 1.65, 0.21, 0, 0.91, -0.22);
  box(g, silver, 2.16, 0.12, 1.44, 0, 0.07, -0.1, 0.055);
  box(g, ink, 1.94, 0.033, 1.29, 0, 0.018, -0.1);
  contact(g, 4.4, 2.6);
}
