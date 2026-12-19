import { group, box, contact, disk, carton, bag, red, gold, ink, paper } from "./objects.mjs";

function bottle(p, assets, index, x, y, z, scale, angle) {
  const holder = group(p, x, y, z, angle);
  const item = assets.bottles[index].clone();
  item.position.set(0, 0, 0);
  item.scale.setScalar(scale);
  holder.add(item);
  contact(holder, 1.7, 1.4);
}
function pedestal(p, x, z, r, h, c) {
  contact(p, r * 3.3, r * 3.3, x, z);
  disk(p, c, r, h, x, h / 2, z);
  disk(p, gold, r + 0.01, 0.043, x, h - 0.065, z);
  disk(p, c, r - 0.018, 0.036, x, h + 0.01, z);
}
export function cellar(p, assets) {
  pedestal(p, -0.35, -0.06, 2.77, 0.39, "#46151b");
  const stage = group(p, -0.35, 0.41, 0);
  pedestal(stage, -0.37, -0.62, 1.64, 0.91, "#891527");
  bottle(stage, assets, 0, -0.53, 0.94, -0.56, 1.58, 0.1);
  bottle(stage, assets, 1, -1.66, 0.02, 0.63, 1.52, 0.14);
  bottle(stage, assets, 2, 0.64, 0.02, 1.19, 1.57, 0.36);
  bottle(stage, assets, 3, 1.59, 0.02, 0.09, 1.49, 0.21);
  const gift = group(p, 2.5, 0, -0.45, -0.26);
  box(gift, "#971626", 1.12, 3.35, 1.05, 0, 1.68, 0, 0.025);
  box(gift, gold, 1.125, 0.034, 1.054, 0, 3.08, 0);
  box(gift, gold, 0.13, 3.37, 1.063, -0.26, 1.69, 0);
  box(gift, gold, 1.131, 0.13, 1.062, 0, 0.62, 0);
  contact(gift, 2.45, 2.2);
}
export function dispatch(p, assets) {
  bag(p, 0.99, -0.68, -0.27, 1.74);
  carton(p, -1.96, 0, -0.35, 0.18, 1.48);
  carton(p, -1.89, 1.69, -0.4, 0.07, 1.36);
  pedestal(p, 0.62, 1.14, 1.65, 0.18, ink);
  bottle(p, assets, 0, -0.07, 0.22, 1.31, 1.38, 0.22);
  bottle(p, assets, 2, 1.22, 0.22, 1.32, 1.35, 0.25);
  const slip = group(p, 2.49, 0, 1.06, -0.27);
  box(slip, paper, 0.82, 1.11, 0.026, 0, 0.58, 0).rotation.x = -0.18;
  for (let i = 0; i < 6; i++)
    box(slip, i === 0 ? red : ink, 0.54, 0.021, 0.012, 0, 0.96 - i * 0.13, -0.048 + i * 0.023);
}
