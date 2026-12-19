import * as T from "three";
import {
  box,
  group,
  mesh,
  graphic,
  monitor,
  carton,
  bag,
  texture,
  contact,
  logo,
  ink,
  silver,
  paper,
  red,
  gold,
} from "./objects.mjs";

function receiptPrinter(parent) {
  const p = group(parent, -2.49, 0, 0.79, 0.64);
  contact(p, 2.6, 2);
  box(p, ink, 1.25, 0.92, 1.32, 0, 0.47, 0, 0.12);
  box(p, "#414048", 1.22, 0.13, 1.29, 0, 0.88, 0, 0.06);
  box(p, "#111016", 0.97, 0.05, 0.135, 0, 0.945, 0.13);
  box(p, "#97dcaa", 0.18, 0.05, 0.025, 0.35, 0.71, 0.66);
  logo(p, 0, 0.42, 0.669, 0.32);
  const map = texture(300, 390, (ctx) => {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 300, 390);
    ctx.fillStyle = ink;
    ctx.font = "bold 34px Arial";
    ctx.fillText("Arcetrix", 82, 57);
    for (let i = 0; i < 7; i++) {
      ctx.fillRect(25, 92 + 26 * i, 100 + (i % 3) * 28, 6);
      ctx.fillRect(218, 92 + 26 * i, 57, 6);
    }
    for (let i = 0; i < 36; i++) ctx.fillRect(42 + 6 * i, 311, 2 + (i % 4), 47);
  });
  graphic(p, map, 0.77, 1.05, 0, 1.44, 0.055).rotation.x = -0.15;
}
function cardReader(parent) {
  const p = group(parent, 1.97, 0, 1.23, -0.35);
  contact(p, 2.15, 2.7);
  const unit = group(p, 0, 0.32, 0);
  unit.rotation.x = 0.16;
  box(unit, ink, 0.92, 0.36, 1.46, 0, 0, 0, 0.13);
  box(unit, "#638487", 0.71, 0.025, 0.51, 0, 0.18, -0.29);
  for (let i = 0; i < 12; i++)
    box(
      unit,
      i === 11 ? "#309879" : i === 9 ? red : silver,
      0.185,
      0.05,
      0.107,
      ((i % 3) - 1) * 0.235,
      0.19,
      0.095 + Math.floor(i / 3) * 0.15,
    );
  box(unit, red, 0.59, 0.032, 0.48, 0.05, 0, 0.96);
  box(unit, gold, 0.16, 0.019, 0.113, -0.08, 0.02, 1.01);
}
export function counter(p, images) {
  const g = group(p, -0.15, 0, -0.23, -0.08);
  monitor(g, images.pos, 4.66, 2.62);
  receiptPrinter(p);
  bag(p, 2.54, -0.43, -0.18, 1.21);
  cardReader(p);
  box(p, ink, 2.42, 0.17, 1.15, -0.16, 0.11, 1.11, 0.07);
  box(p, "#dedddd", 2.39, 0.043, 1.09, -0.16, 0.196, 1.11);
  for (let i = 0; i < 40; i++)
    box(p, ink, 0.185, 0.04, 0.17, -1.13 + (i % 10) * 0.212, 0.24, 0.79 + Math.floor(i / 10) * 0.214);
  contact(p, 4, 1.8, -0.16, 1.18);
}
export function warehouse(p, images) {
  monitor(group(p, 0.55, 0, -0.52, -0.08), images.inventory, 4.45, 2.5);
  const stack = group(p, -1.96, 0, 0.88, 0.05);
  for (let i = 0; i < 3; i++) box(stack, "#976540", 0.29, 0.26, 1.81, (i - 1) * 1.2, 0.13, 0);
  for (let i = 0; i < 5; i++) box(stack, "#dda776", 2.92, 0.095, 0.3, 0, 0.29, (i - 2) * 0.366);
  carton(stack, -0.7, 0.35, 0, 0, 0.86);
  carton(stack, 0.7, 0.35, 0, 0, 0.86);
  carton(stack, -0.42, 1.35, -0.13, 0.14, 0.86);
  carton(p, 2.17, 0, 1.18, -0.21, 1.05);
  contact(p, 6, 3.2, -0.53, 0.68);
}
export function reports(p, images) {
  monitor(group(p, -0.46, 0, -0.42, -0.12), images.analytics, 4.55, 2.56);
  const ledger = group(p, -1.82, 0, 1.02, 0.08);
  for (let i = 0; i < 3; i++) {
    const book = group(ledger, 0, 0.15 + i * 0.27, 0, i * 0.1);
    box(book, i === 1 ? red : ink, 2.14, 0.26, 1.5, 0, 0, 0);
    box(book, paper, 2.06, 0.18, 1.49, 0, 0, 0.022);
  }
  contact(ledger, 3.4, 2.7);
  logo(ledger, 0, 0.826, 0, 0.56).rotation.x = -Math.PI / 2;
  const chart = group(p, 2.1, 0, 0.96, -0.1);
  for (const [i, h] of [1, 1.62, 2.28].entries()) {
    box(chart, [silver, "#e98474", red][i], 0.56, h, 0.64, (i - 1) * 0.66, h / 2, 0, 0.065);
  }
  contact(chart, 3.4, 1.9);
  for (let i = 0; i < 5; i++)
    mesh(chart, new T.CylinderGeometry(0.37, 0.37, 0.098, 48), gold, -1.17, 0.055 + i * 0.105, 0.64);
}
