import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { CALL_EVERY_MS, soundPath, type Sound } from "../src/core.ts";

/** .snd is raw 16-bit mono PCM at 44.1 kHz: two bytes per sample. */
const BYTES_PER_MS = (44_100 * 2) / 1000;

const CALLS: readonly Sound[] = ([1, 2, 3, 4] as const).map((hunger) => ({ kind: "call", hunger }));

const pcm = (sound: Sound) => readFileSync(new URL(`../src/${soundPath(sound)}`, import.meta.url));

/** The loudest sample, as a share of full scale. */
function peak(sound: Sound): number {
  const data = pcm(sound);
  let max = 0;
  for (let i = 0; i + 1 < data.length; i += 2) max = Math.max(max, Math.abs(data.readInt16LE(i)));
  return max / 32768;
}

test("every call is audible, and louder the hungrier the fish", () => {
  const peaks = CALLS.map(peak);
  assert.ok(peaks[0] > 0.5, `the first call is (nearly) silent: ${peaks[0]}`);
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] > peaks[i - 1], `call ${i + 1} is not louder`);
});

test("every sound ends long before the next call", () => {
  for (const sound of [{ kind: "eat" } as const, ...CALLS]) {
    const ms = pcm(sound).length / BYTES_PER_MS;
    assert.ok(ms > 0 && ms < 2000, `${soundPath(sound)} lasts ${ms} ms`);
    assert.ok(ms < CALL_EVERY_MS[4], `${soundPath(sound)} outlasts the fastest call`);
  }
});
