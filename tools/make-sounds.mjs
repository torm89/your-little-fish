// Generates the app's sounds into src/sounds/: node tools/make-sounds.mjs
//
// The BUSY Bar plays raw PCM: 16-bit little-endian, mono, 44.1 kHz (.snd).
// "eat" is a soft bubble pop, the fish taking a pellet: a short tone whose
// pitch rises fast, as a bubble's does, fading quickly. Quiet on purpose.
//
// "hungry-1" to "hungry-4" are the fish calling for food, one per hunger
// level: the Alerter's marimba chimes, the same G5 note, so a hungrier fish
// knocks more times and faster, harder, louder and brighter. A marimba bar
// is a warm fundamental with a quick knock of upper partials (about 3.9x
// and 9.2x) that fade first.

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

const MARIMBA_ATTACK_S = 0.004;
/** How long the last knock rings, at least. */
const TAIL_S = 0.45;
const NOTE_HZ = 783.99;

/**
 * Knocks (seconds in), and how they are struck: `peak` is the loudest
 * sample, `hard` the mallet's knock, `octave` a doubling an octave up,
 * `decay` how fast a knock fades (seconds).
 */
const CALLS = {
  "hungry-1": { knocks: [0], peak: 0.55, hard: 0.6, octave: 0, decay: 0.34 },
  "hungry-2": { knocks: [0, 0.2], peak: 0.68, hard: 0.85, octave: 0, decay: 0.3 },
  "hungry-3": { knocks: [0, 0.15, 0.3], peak: 0.78, hard: 1.05, octave: 0.3, decay: 0.26 },
  "hungry-4": { knocks: [0, 0.1, 0.2, 0.3], peak: 0.85, hard: 1.3, octave: 0.45, decay: 0.2 },
};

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

function marimba(t, hz, decay, hard) {
  return (
    Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay) +
    hard * 0.35 * Math.sin(2 * Math.PI * hz * 3.93 * t) * Math.exp(-t / (decay * 0.18)) +
    hard * 0.12 * Math.sin(2 * Math.PI * hz * 9.2 * t) * Math.exp(-t / (decay * 0.06))
  );
}

function knocks({ knocks, hard, octave, decay }) {
  const length = Math.max(...knocks) + Math.max(TAIL_S, decay * 2.2);
  const mix = new Float64Array(Math.round(length * RATE));
  const notes = [[NOTE_HZ, 1]];
  if (octave > 0) notes.push([NOTE_HZ * 2, octave]);
  for (const at of knocks) {
    const start = Math.round(at * RATE);
    for (let i = 0; start + i < mix.length; i++) {
      const t = i / RATE;
      const attack = Math.min(1, t / MARIMBA_ATTACK_S);
      for (const [hz, level] of notes) mix[start + i] += level * attack * marimba(t, hz, decay, hard);
    }
  }
  // Fade the last 30 ms, so the cut tail never clicks.
  const fade = Math.round(0.03 * RATE);
  for (let i = 0; i < fade; i++) mix[mix.length - 1 - i] *= i / fade;
  return mix;
}

function pcm(samples, peak) {
  const max = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  // A silent result would normalise to NaN and be written as zeros: fail instead.
  if (!(max > 0)) throw new Error("the sound came out silent");
  const buf = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => buf.writeInt16LE(Math.round((v / max) * peak * 32767), i * 2));
  return buf;
}

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "sounds");
mkdirSync(out, { recursive: true });
const sounds = { eat: pcm(bubble(), PEAK) };
for (const [name, call] of Object.entries(CALLS)) sounds[name] = pcm(knocks(call), call.peak);
for (const [name, data] of Object.entries(sounds)) {
  writeFileSync(join(out, `${name}.snd`), data);
  console.log(`${name}.snd  ${(data.length / 2 / RATE).toFixed(2)} s`);
}
