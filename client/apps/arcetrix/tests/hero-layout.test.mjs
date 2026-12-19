import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHANNELS, LABELS, PAD, VIEW, project, toPercent, trackPoint } from "../src/components/hero-layout.ts";

test("each model has a direct, unique destination and a label inside the mobile canvas", () => {
  assert.deepEqual(new Set(LABELS.map(l => l.id)), new Set(["core", ...CHANNELS.map(c => c.id)]));
  assert.equal(new Set(LABELS.map(l => l.href)).size, 4);
  for (const label of LABELS) {
    assert.match(label.href, /^\/[a-z/-]+\/?(#module-pos)?$/);
    const [x,y] = toPercent(project(label.anchor));
    assert.ok(x >= 17 && x <= 83 && y >= 13 && y <= 84, label.id);
  }
});

test("order routes meet the edge of each plinth and stay above the ground", () => {
  for (const channel of CHANNELS) {
    const [x,y,z] = trackPoint(channel,1);
    assert.ok(Math.abs(Math.hypot(x-channel.position[0], z-channel.position[2])-PAD.radius)<0.01);
    assert.ok(y > 0 && y <= PAD.height);
    assert.ok(Math.hypot(x,z) > Math.hypot(...trackPoint(channel,0)));
  }
});

test("the poster matches the camera aspect ratio and all channel renders are available", () => {
  const dimensions = name => {
    const file = readFileSync(new URL(`../public/art/${name}.webp`, import.meta.url));
    assert.equal(file.toString("ascii", 8, 16), "WEBPVP8X");
    return [file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1];
  };
  const [width, height] = dimensions("core-channels");
  assert.ok(Math.abs(width / height - VIEW.width / VIEW.height) < 1e-8);
  for (const { id } of LABELS) assert.deepEqual(dimensions(id), [384, 384]);
});
