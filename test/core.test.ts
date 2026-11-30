import assert from "node:assert/strict";
import { test } from "node:test";

import { box, MAX_SPEED, sameScreen, screen, SPECIES, start, step, type Screen, type Species, type State } from "../src/core.ts";

const TICK = 50;
const SEEDS = [1, 2, 3, 42, 1234567, 0xdeadbeef];

/** Runs a species for `ms` at the app's tick, handing each state to `see`. */
function run(species: Species, seed: number, ms: number, see: (s: State) => void): State {
  let s = start(species, seed);
  for (let t = 0; t < ms; t += TICK) {
    s = step(s, TICK);
    see(s);
  }
  return s;
}

const TEN_MINUTES = 10 * 60 * 1000;

test("every animal stays in the water", () => {
  for (const species of SPECIES) {
    const b = box(species);
    for (const seed of SEEDS) {
      run(species, seed, TEN_MINUTES, (s) => {
        const { x, y } = screen(s);
        assert.ok(x >= b.xMin && x <= b.xMax, `${species} seed ${seed}: x=${x}`);
        assert.ok(y >= b.yMin && y <= b.yMax, `${species} seed ${seed}: y=${y}`);
      });
    }
  }
});

test("nobody swims faster than the fastest burst", () => {
  for (const species of SPECIES) {
    for (const seed of SEEDS) {
      run(species, seed, TEN_MINUTES, (s) => {
        assert.ok(Math.hypot(s.body.vx, s.body.vy) <= MAX_SPEED + 1e-9, `${species} seed ${seed}`);
      });
    }
  }
});

test("a fish or dolphin never swims backwards", () => {
  for (const species of ["fish", "dolphin"] as const) {
    for (const seed of SEEDS) {
      run(species, seed, TEN_MINUTES, (s) => {
        if (s.species === "jellyfish" || Math.abs(s.body.vx) < 0.6) return;
        assert.equal(Math.sign(s.body.vx), s.facing, `${species} seed ${seed} at ${s.t} ms`);
      });
    }
  }
});

test("the fish roams the whole tank, turns, darts and rests", () => {
  for (const seed of SEEDS) {
    let minX = Infinity;
    let maxX = -Infinity;
    let turns = 0;
    let resting = 0;
    let fast = 0;
    let facing = 0;
    run("fish", seed, TEN_MINUTES, (s) => {
      if (s.species !== "fish") return;
      minX = Math.min(minX, s.body.x);
      maxX = Math.max(maxX, s.body.x);
      if (facing !== 0 && s.facing !== facing) turns++;
      facing = s.facing;
      const speed = Math.hypot(s.body.vx, s.body.vy);
      if (speed < 0.5) resting += TICK;
      if (speed > 7) fast += TICK;
    });
    assert.ok(maxX - minX > 40, `seed ${seed}: roamed ${maxX - minX} px`);
    assert.ok(turns > 20, `seed ${seed}: ${turns} turns`);
    assert.ok(resting > TEN_MINUTES * 0.05, `seed ${seed}: rested ${resting} ms`);
    assert.ok(fast > 0, `seed ${seed}: never darted`);
  }
});

test("a swimmer heading somewhere never stalls on one pixel", () => {
  for (const species of ["fish", "dolphin"] as const) {
    for (const seed of SEEDS) {
      let since = 0;
      let at = "";
      run(species, seed, TEN_MINUTES, (s) => {
        const { x, y } = screen(s);
        const here = `${x},${y}`;
        if (s.act.kind !== "swim" || here !== at) since = s.t;
        at = here;
        assert.ok(s.t - since < 1000, `${species} seed ${seed}: stuck at ${here} from ${since} ms`);
      });
    }
  }
});

test("the tail beats faster the faster the animal swims", () => {
  for (const species of ["fish", "dolphin"] as const) {
    for (const seed of SEEDS) {
      // Beats per second, by speed in px/s rounded down to 2 px/s bands.
      const bands = new Map<number, { sum: number; n: number }>();
      run(species, seed, TEN_MINUTES, (s) => {
        if (s.act.kind !== "swim") return;
        const band = 2 * Math.floor(Math.hypot(s.body.vx, s.body.vy) / 2);
        const b = bands.get(band) ?? { sum: 0, n: 0 };
        bands.set(band, { sum: b.sum + s.body.beat, n: b.n + 1 });
      });
      // Only bands with enough time in them, slow to fast.
      const rates = [...bands.entries()]
        .filter(([, b]) => b.n > 100)
        .sort(([a], [b]) => a - b)
        .map(([, b]) => b.sum / b.n);
      assert.ok(rates.length >= 3, `${species} seed ${seed}: too few speeds`);
      for (let i = 1; i < rates.length; i++) {
        assert.ok(rates[i] > rates[i - 1], `${species} seed ${seed}: ${rates.map((r) => r.toFixed(2)).join(" < ")}`);
      }
      // In proportion to speed, as in real fish: not a fixed rate with a little added for speed.
      assert.ok(rates[rates.length - 1] > 4 * rates[0], `${species} seed ${seed}: ${rates.map((r) => r.toFixed(2)).join(" < ")}`);
    }
  }
});

test("a coasting tail is held straight", () => {
  for (const species of ["fish", "dolphin"] as const) {
    for (const seed of SEEDS) {
      run(species, seed, TEN_MINUTES, (s) => {
        if (s.act.kind !== "brake") return;
        assert.equal(screen(s).look.pose, "straight", `${species} seed ${seed} at ${s.t} ms`);
      });
    }
  }
});

test("the dolphin keeps moving", () => {
  for (const seed of SEEDS) {
    let still = 0;
    run("dolphin", seed, TEN_MINUTES, (s) => {
      if (Math.hypot(s.body.vx, s.body.vy) < 0.5) still += TICK;
    });
    // Only while turning around.
    assert.ok(still < TEN_MINUTES * 0.25, `seed ${seed}: still for ${still} ms`);
  }
});

test("a jellyfish rises when it pulses and sinks between pulses", () => {
  for (const seed of SEEDS) {
    let pulses = 0;
    let rising = 0;
    let sinking = 0;
    let before: State | null = null;
    run("jellyfish", seed, TEN_MINUTES, (s) => {
      if (s.species !== "jellyfish") return;
      if (s.act.kind === "pulse" && before?.species === "jellyfish" && before.act.kind === "drift") pulses++;
      if (s.act.kind === "pulse") {
        assert.equal(screen(s).look.pose, "squeeze");
        if (s.body.vy < 0) rising++;
      } else if (s.body.vy > 0) sinking++;
      before = s;
    });
    assert.ok(pulses > 100, `seed ${seed}: ${pulses} pulses`);
    assert.ok(rising > 0 && sinking > 0);
  }
});

test("the same seed gives the same swim", () => {
  const trace = (seed: number): Screen[] => {
    const out: Screen[] = [];
    run("fish", seed, 60_000, (s) => out.push(screen(s)));
    return out;
  };
  assert.deepEqual(trace(7), trace(7));
  assert.notDeepEqual(trace(7), trace(8));
});

test("the screen changes only a few times a second", () => {
  for (const species of SPECIES) {
    for (const seed of SEEDS) {
      let changes = 0;
      let shown: Screen | null = null;
      run(species, seed, TEN_MINUTES, (s) => {
        const next = screen(s);
        if (shown === null || !sameScreen(shown, next)) changes++;
        shown = next;
      });
      const perSecond = changes / (TEN_MINUTES / 1000);
      assert.ok(perSecond < 12, `${species} seed ${seed}: ${perSecond.toFixed(1)} draws/s`);
    }
  }
});

test("a long stall does not throw the animal out of the water", () => {
  for (const species of SPECIES) {
    const b = box(species);
    let s = start(species, 5);
    for (let i = 0; i < 200; i++) s = step(s, i % 10 === 0 ? 60_000 : TICK);
    const { x, y } = screen(s);
    assert.ok(x >= b.xMin && x <= b.xMax && y >= b.yMin && y <= b.yMax);
  }
});
