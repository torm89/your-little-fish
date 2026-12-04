import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

import { configFromSettings } from "../src/config.ts";
import { FISH_SIZE, HEIGHT, MAX_PELLETS, sandTop, WATER as TANK, WIDTH, type Screen } from "../src/core.ts";
import { BACKGROUND, FISH, type Art } from "../src/sprites.ts";
import { elements, FRAME, WATER } from "../src/view.ts";

function checkArt(name: string, art: Art, width: number, height: number): void {
  assert.equal(art.grid.length, height, `${name}: height`);
  for (const row of art.grid) {
    assert.equal(row.length, width, `${name}: row "${row}"`);
    for (const ch of row) assert.ok(ch === "." || ch in art.palette, `${name}: "${ch}" has no color`);
  }
}

const SCREEN: Screen = {
  fish: { pose: "straight", facing: 1, x: 10, y: 3 },
  pellets: [{ x: 30, y: 4 }],
  hunger: 2,
  frameOn: true,
};

test("every sprite has the fish's size and only known colors", () => {
  for (const [pose, art] of Object.entries(FISH)) checkArt(`fish ${pose}`, art, FISH_SIZE.width, FISH_SIZE.height);
  checkArt("background", BACKGROUND, WIDTH, HEIGHT);
});

test("the sand never rises into the water the fish uses", () => {
  for (let x = TANK.left; x < TANK.right; x++) assert.ok(sandTop(x) >= TANK.bottom, `column ${x}`);
  for (let y = TANK.top; y < TANK.bottom; y++) {
    assert.equal(BACKGROUND.grid[y].slice(TANK.left, TANK.right), "w".repeat(TANK.right - TANK.left), `row ${y}`);
  }
});

test("the same elements always, by id and type, each on its own layer", () => {
  const a = elements(SCREEN);
  const b = elements({ ...SCREEN, pellets: [], frameOn: false, fish: { ...SCREEN.fish, facing: -1 } });
  assert.deepEqual(
    a.map((e) => [e.id, e.type]),
    b.map((e) => [e.id, e.type]),
  );
  assert.equal(a.filter((e) => e.id.startsWith("pellet")).length, MAX_PELLETS);
  const layers = [WATER, ...a].map((e) => e.z_index);
  assert.equal(new Set(layers).size, layers.length, "two elements share a z_index");
});

test("the frame takes the hunger's color, and goes dark when it blinks off", () => {
  const frame = (s: Screen) => elements(s).find((e) => e.id === "frame");
  for (const hunger of [0, 1, 2, 3, 4] as const) {
    const f = frame({ ...SCREEN, hunger });
    assert.ok(f && f.type === "rectangle" && f.border_color === FRAME[hunger]);
  }
  const off = frame({ ...SCREEN, hunger: 4, frameOn: false });
  assert.ok(off && off.type === "rectangle" && off.border_color === "#00000000");
});

test("the fish is mirrored when facing left", () => {
  const fish = (s: Screen) => elements(s).find((e) => e.id === "fish");
  const right = fish(SCREEN);
  const left = fish({ ...SCREEN, fish: { ...SCREEN.fish, facing: -1 } });
  assert.ok(right?.type === "xpmbitmap" && left?.type === "xpmbitmap");
  assert.ok(right.data.includes("aa.aaba."));
  assert.ok(left.data.includes(".abaa.aa"));
});

test("settings set how fast the fish gets hungry and how long it calls, and a bad value falls back loudly", () => {
  assert.deepEqual(configFromSettings({ hunger_hours: 4, max_call_min: 3 }), {
    config: { levelMs: 3_600_000, callMs: 180_000 },
    problems: [],
  });
  assert.deepEqual(configFromSettings(null), { config: { levelMs: 7_200_000, callMs: 600_000 }, problems: [] });
  const bad = configFromSettings({ hunger_hours: 0, max_call_min: 1.5 });
  assert.deepEqual(bad.config, { levelMs: 7_200_000, callMs: 600_000 });
  assert.equal(bad.problems.length, 2);
});

test("the eating sound is short, quiet and not silent", () => {
  const pcm = readFileSync(new URL("../src/sounds/eat.snd", import.meta.url));
  const samples = pcm.length / 2;
  let peak = 0;
  for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
  assert.ok(samples / 44_100 < 0.25, "short");
  assert.ok(peak > 1000 && peak < 0.4 * 32767, `peak ${peak}`);
});
