import * as T from "three";
import {
  box,
  group,
  mesh,
  graphic,
  monitor,
  disk,
  texture,
  contact,
  ink,
  silver,
  gold,
  paper,
} from "./objects.mjs";

function chair(parent, x, z, turn, scale) {
  const g = group(parent, x, 0, z, turn);
  g.scale.setScalar(scale);
  contact(g, 3.6, 3.2);
  for (const x of [-0.8, 0.8])
    for (const z of [-0.63, 0.63]) {
      box(g, "#71412d", 0.13, 0.66, 0.13, x, 0.33, z).rotation.z = -x * 0.11;
      disk(g, gold, 0.096, 0.11, x, 0.055, z);
    }
  box(g, "#a74421", 2.22, 0.49, 1.89, 0, 0.69, 0, 0.23);
  box(g, "#be542b", 2.23, 1.68, 0.54, 0, 1.35, -0.74, 0.26).rotation.x = -0.16;
  box(g, "#d47445", 1.61, 0.39, 1.55, 0, 1.02, 0.13, 0.18);
  box(g, "#ce6431", 1.61, 1.23, 0.41, 0, 1.64, -0.41, 0.2).rotation.x = -0.17;
  for (const x of [-0.944, 0.944]) box(g, "#c55d2b", 0.38, 0.82, 1.8, x, 1.08, 0.01, 0.19);
  box(g, "#f6e4c9", 0.78, 0.77, 0.34, -0.34, 1.58, 0.01, 0.17).rotation.set(-0.25, 0.2, 0.28);
}
function lamp(p, x, z) {
  const g = group(p, x, 0, z);
  disk(g, ink, 0.54, 0.12, 0, 0.07, 0);
  disk(g, gold, 0.041, 3.32, 0, 1.68, 0);
  mesh(g, new T.CylinderGeometry(0.44, 0.73, 0.88, 60), "#f4dec0", 0, 3.4, 0);
  disk(g, gold, 0.096, 0.15, 0, 3.85, 0);
  contact(g, 2.2, 2);
}
export function lounge(p) {
  const rug = disk(p, "#ded1c1", 2.65, 0.06, 0, 0.04, 0);
  rug.scale.x = 1.18;
  chair(p, -0.68, 0.36, 0.57, 1.56);
  lamp(p, 1.94, -1.02);
  disk(p, ink, 0.5, 0.1, 1.88, 0.87, 1.03);
  disk(p, gold, 0.055, 0.98, 1.88, 0.53, 1.03);
  disk(p, "#77513a", 0.92, 0.12, 1.88, 1.07, 1.03);
  disk(p, paper, 0.15, 0.46, 1.88, 1.34, 1.03);
  mesh(p, new T.SphereGeometry(0.29, 36, 36), paper, 1.88, 1.35, 1.03);
  disk(p, "#d1bea3", 0.125, 0.23, 1.88, 1.66, 1.03);
  contact(p, 7, 5.4);
}
function catalogue(image, phone = false) {
  const w = phone ? 590 : 1440,
    h = phone ? 1210 : 810;
  return texture(w, h, (c) => {
    c.fillStyle = "#fbf5ed";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#2f221a";
    c.font = "bold 46px Georgia";
    c.fillText("Form & Frame", 40, 78);
    if (!phone) {
      c.font = "28px Arial";
      c.fillText("Collection        Showroom        Contact", 890, 73);
    } else for (let i = 0; i < 3; i++) c.fillRect(490, 47 + i * 12, 52, 4);
    const viewH = h - 151,
      viewW = w - 52;
    const scale = Math.max(viewW / image.width, viewH / image.height);
    const sw = viewW / scale,
      sh = viewH / scale;
    c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 26, 125, viewW, viewH);
    const gradient = c.createLinearGradient(0, h, 0, 130);
    gradient.addColorStop(0, "#160b04d9");
    gradient.addColorStop(0.85, "#120b0300");
    c.fillStyle = gradient;
    c.fillRect(26, 125, viewW, viewH);
    c.fillStyle = paper;
    c.font = phone ? "64px Georgia" : "86px Georgia";
    c.fillText("Room to", 63, h - 255);
    c.fillText("unwind.", 63, h - 168);
    c.fillRect(64, h - 128, 281, 61);
    c.fillStyle = ink;
    c.font = "24px Arial";
    c.fillText("Explore the collection", 88, h - 89);
  });
}
function phone(parent, image, x, z, s) {
  const g = group(parent, x, 0, z, 0.12);
  g.scale.setScalar(s);
  const shell = group(g, 0, 1.78, 0);
  shell.rotation.x = -0.11;
  box(shell, silver, 1.81, 3.57, 0.22, 0, 0, 0, 0.11);
  box(shell, ink, 1.78, 3.54, 0.19, 0, 0, 0.035, 0.095);
  graphic(shell, catalogue(image, true), 1.64, 3.36, 0, 0, 0.133);
  box(shell, ink, 0.47, 0.055, 0.02, 0, 1.63, 0.142);
  box(shell, silver, 0.035, 0.4, 0.1, 0.91, 0.8, 0);
  contact(g, 3, 1.65);
}
export function desktop(p, images) {
  monitor(group(p, -0.32, 0, -0.41, -0.08), catalogue(images.showroom.image), 5.26, 2.96);
  phone(p, images.showroom.image, 2.49, 1.13, 0.77);
  chair(p, -2.16, 1.11, 0.75, 0.84);
}
export function mobile(p, images) {
  chair(p, -1.05, 0.31, 0.71, 1.44);
  lamp(p, -2.78, -1.1);
  phone(p, images.showroom.image, 1.9, 0.45, 1.34);
}
