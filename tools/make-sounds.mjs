// Generates the app's sounds into src/sounds/: node tools/make-sounds.mjs
//
// The BUSY Bar plays raw PCM: 16-bit little-endian, mono, 44.1 kHz (.snd).
// "eat" is a soft bubble pop, the fish taking a pellet: a short tone whose
// pitch rises fast, as a bubble's does, fading quickly. Quiet on purpose.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 44_100;
const LENGTH_S = 0.12;
const ATTACK_S = 0.003;
const FROM_HZ = 380;
const TO_HZ = 1150;
/** How fast the pitch climbs, and the sound fades (seconds). */
const RISE_S = 0.035;
const DECAY_S = 0.03;
/** The loudest sample, of full scale. */
const PEAK = 0.3;

function bubble() {
  const n = Math.round(LENGTH_S * RATE);
  const out = new Float64Array(n);
  let angle = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const hz = TO_HZ - (TO_HZ - FROM_HZ) * Math.exp(-t / RISE_S);
    angle += (2 * Math.PI * hz) / RATE;
    out[i] = Math.sin(angle) * Math.min(1, t / ATTACK_S) * Math.exp(-t / DECAY_S);
  }
  // Fade the last 10 ms, so the cut tail never clicks.
  const fade = Math.round(0.01 * RATE);
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return out;
}

function pcm(samples) {
  const max = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  // A silent result would normalise to NaN and be written as zeros: fail instead.
  if (!(max > 0)) throw new Error("the sound came out silent");
  const buf = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => buf.writeInt16LE(Math.round((v / max) * PEAK * 32767), i * 2));
  return buf;
}

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "sounds");
mkdirSync(out, { recursive: true });
const data = pcm(bubble());
writeFileSync(join(out, "eat.snd"), data);
console.log(`eat.snd  ${(data.length / 2 / RATE).toFixed(2)} s`);
