import assert from "node:assert/strict";
import { test } from "node:test";

import { configFromSettings } from "../src/config.ts";
import { HEIGHT, SIZES, WATER as TANK, WIDTH } from "../src/core.ts";
import { BACKGROUND, DOLPHIN, FISH, JELLYFISH, type Art } from "../src/sprites.ts";
import { animal, WATER } from "../src/view.ts";

function checkArt(name: string, art: Art, width: number, height: number): void {
  assert.equal(art.grid.length, height, `${name}: height`);
  for (const row of art.grid) {
    assert.equal(row.length, width, `${name}: row "${row}"`);
    for (const ch of row) assert.ok(ch === "." || ch in art.palette, `${name}: "${ch}" has no color`);
  }
}

test("every sprite has its species' size and only known colors", () => {
  for (const [pose, art] of Object.entries(FISH)) checkArt(`fish ${pose}`, art, SIZES.fish.width, SIZES.fish.height);
  for (const [pose, art] of Object.entries(DOLPHIN)) checkArt(`dolphin ${pose}`, art, SIZES.dolphin.width, SIZES.dolphin.height);
  for (const [pose, art] of Object.entries(JELLYFISH)) checkArt(`jellyfish ${pose}`, art, SIZES.jellyfish.width, SIZES.jellyfish.height);
  checkArt("background", BACKGROUND, WIDTH, HEIGHT);
});

test("the sand never rises into the water the animals use", () => {
  for (let y = TANK.top; y < TANK.bottom; y++) {
    assert.equal(BACKGROUND.grid[y].slice(TANK.left, TANK.right), "w".repeat(TANK.right - TANK.left), `row ${y}`);
  }
});

test("the animal is drawn over the water, mirrored when facing left", () => {
  const right = animal({ look: { species: "fish", pose: "straight", facing: 1 }, x: 10, y: 3 });
  const left = animal({ look: { species: "fish", pose: "straight", facing: -1 }, x: 10, y: 3 });
  assert.ok((right.z_index ?? 0) > (WATER.z_index ?? 0));
  assert.equal(right.type, "xpmbitmap");
  assert.equal(left.type, "xpmbitmap");
  if (right.type !== "xpmbitmap" || left.type !== "xpmbitmap") return;
  assert.notEqual(right.data, left.data);
  assert.ok(right.data.includes("aa.aaba."));
  assert.ok(left.data.includes(".abaa.aa"));
});

test("settings pick the animal, and a bad value falls back loudly", () => {
  assert.deepEqual(configFromSettings({ fish: "dolphin" }), { config: { species: "dolphin" }, problems: [] });
  assert.deepEqual(configFromSettings(null), { config: { species: "fish" }, problems: [] });
  const bad = configFromSettings({ fish: "shark" });
  assert.equal(bad.config.species, "fish");
  assert.equal(bad.problems.length, 1);
});
