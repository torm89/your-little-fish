import assert from "node:assert/strict";
import { test } from "node:test";

import {
  advance,
  BOX,
  CALL_EVERY_MS,
  eat,
  feed,
  hungerAt,
  hungerLevel,
  MAX_PELLETS,
  MAX_SPEED,
  sandTop,
  screen,
  start,
  STARVING,
  step,
  type Hunger,
  type Sound,
  type State,
} from "../src/core.ts";

const TICK = 50;
const SEEDS = [1, 2, 3, 42, 1234567, 0xdeadbeef];
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** 8 hours from fed to starving, the default. */
const LEVEL = 2 * HOUR;
const T0 = Date.UTC(2026, 11, 3, 9, 0, 0);
/** The default settings: the fish calls for 10 minutes at each hunger. */
const CONFIG = { levelMs: LEVEL, callMs: 10 * MINUTE };

/** A fish whose hunger sits at `hunger` levels when the run starts. */
function fishAt(seed: number, hunger: number): State {
  return start(seed, T0, T0 - hunger * LEVEL);
}

/**
 * Runs the fish for `ms` at the app's tick, showing each state to `see`,
 * which only looks. With `feedEveryMs`, a pellet falls in that often.
 */
function run(s: State, ms: number, see: (s: State) => void = () => {}, feedEveryMs = 0): State {
  const end = s.now + ms;
  let fedAt = s.now;
  while (s.now < end) {
    s = step(s, s.now + TICK, LEVEL);
    see(s);
    if (feedEveryMs > 0 && s.now - fedAt >= feedEveryMs) {
      s = feed(s);
      fedAt = s.now;
    }
  }
  return s;
}

const level = (s: State): Hunger => hungerLevel(hungerAt(s.zeroAt, s.now, LEVEL));

// --- Hunger ---

test("hunger grows one level every two hours, and stops at starving", () => {
  const at = (h: number) => hungerLevel(hungerAt(T0, T0 + h * HOUR, LEVEL));
  assert.deepEqual([0, 1.9, 2, 4, 6, 7.99, 8, 30].map(at), [0, 0, 1, 2, 3, 3, 4, 4]);
  // A clock set back does not make the fish fuller than fed.
  assert.equal(hungerAt(T0, T0 - HOUR, LEVEL), 0);
});

test("each pellet takes one level off: a starving fish needs four", () => {
  let zeroAt = T0 - 30 * HOUR; // starving, long ago
  const levels: Hunger[] = [];
  for (let i = 0; i < 4; i++) {
    zeroAt = eat(zeroAt, T0, LEVEL);
    levels.push(hungerLevel(hungerAt(zeroAt, T0, LEVEL)));
  }
  assert.deepEqual(levels, [3, 2, 1, 0]);
  // And never below zero.
  assert.equal(eat(T0 - 0.5 * LEVEL, T0, LEVEL), T0);
});

// --- Pellets ---

test("a pellet falls in at the top; no more than five at once", () => {
  let s = fishAt(1, 0);
  for (let i = 0; i < 9; i++) s = feed(s);
  assert.equal(s.pellets.length, MAX_PELLETS);
  for (const p of s.pellets) assert.ok(p.y < 2 && p.x > 1 && p.x < 71);
});

test("a fed fish turns food down: the pellet lands on the sand and dissolves", () => {
  for (const seed of SEEDS) {
    let s = feed(fishAt(seed, 0.2));
    let landed = false;
    s = run(s, 20_000, (x) => {
      const p = x.pellets[0];
      if (p && p.landedAt !== null) {
        landed = true;
        assert.equal(Math.round(p.y), sandTop(Math.round(p.x)) - 1, "rests on the sand");
      }
    });
    assert.equal(s.meals, 0, `seed ${seed}`);
    assert.ok(landed, `seed ${seed}: never landed`);
    assert.equal(s.pellets.length, 0, `seed ${seed}: did not dissolve`);
  }
});

test("a hungry fish chases a pellet and eats it, one level less hungry", () => {
  let caught = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const s0 = feed(fishAt(seed, 2.5));
    const s = run(s0, 15_000);
    if (s.meals === 1) {
      caught++;
      assert.equal(level(s), 1, `seed ${seed}`);
      assert.equal(s.pellets.length, 0);
    }
  }
  // It only misses when the pellet falls far away and sinks out of reach.
  assert.ok(caught >= 45, `caught ${caught} of 50`);
});

test("a starving fish fed four pellets is fed again", () => {
  for (const seed of SEEDS) {
    let s = fishAt(seed, 30);
    assert.equal(level(s), STARVING);
    // One pellet at a time, as a person pressing START would.
    for (let i = 0; i < 4 && s.meals === i; i++) s = run(feed(s), 15_000);
    assert.equal(s.meals, 4, `seed ${seed}`);
    assert.equal(level(s), 0, `seed ${seed}`);
  }
});

// --- Swimming ---

const TEN_MINUTES = 10 * MINUTE;

test("the fish stays in the water, at every hunger, with food or without", () => {
  for (const seed of SEEDS) {
    for (const hunger of [0, 1.5, 2.5, 3.5, 4]) {
      let meals = 0;
      run(
        fishAt(seed, hunger),
        TEN_MINUTES,
        (x) => {
          const { fish } = screen(x, LEVEL);
          assert.ok(fish.x >= BOX.xMin && fish.x <= BOX.xMax && fish.y >= BOX.yMin && fish.y <= BOX.yMax);
          assert.ok(Math.hypot(x.body.vx, x.body.vy) <= MAX_SPEED + 1e-9);
          meals = x.meals;
        },
        20_000,
      );
      if (hunger >= 1) assert.ok(meals > 0, `seed ${seed} hunger ${hunger}: never ate`);
    }
  }
});

test("the fish never swims backwards", () => {
  for (const seed of SEEDS) {
    run(fishAt(seed, 1.5), TEN_MINUTES, (s) => {
      if (Math.abs(s.body.vx) < 0.6) return;
      assert.equal(Math.sign(s.body.vx), s.facing, `seed ${seed} at ${s.now - T0} ms`);
    });
  }
});

test("hungrier, the fish swims slower and lower", () => {
  const habits = (hunger: number) => {
    let speed = 0;
    let depth = 0;
    let n = 0;
    for (const seed of SEEDS) {
      run(fishAt(seed, hunger), TEN_MINUTES, (s) => {
        speed += Math.hypot(s.body.vx, s.body.vy);
        depth += s.body.y;
        n++;
      });
    }
    return { speed: speed / n, depth: depth / n };
  };
  // Hunger keeps its level through ten minutes from these starting points.
  const fed = habits(0);
  const hungry = habits(2.5);
  const starving = habits(30);
  assert.ok(fed.speed > hungry.speed && hungry.speed > starving.speed, `${fed.speed} > ${hungry.speed} > ${starving.speed}`);
  assert.ok(starving.depth > fed.depth + 1.5, `starving at ${starving.depth}, fed at ${fed.depth}`);
});

test("the tail beats in proportion to speed", () => {
  for (const seed of SEEDS) {
    const bands = new Map<number, { sum: number; n: number }>();
    run(fishAt(seed, 0), TEN_MINUTES, (s) => {
      if (s.act.kind !== "swim") return;
      const band = 2 * Math.floor(Math.hypot(s.body.vx, s.body.vy) / 2);
      const b = bands.get(band) ?? { sum: 0, n: 0 };
      bands.set(band, { sum: b.sum + s.body.beat, n: b.n + 1 });
    });
    const rates = [...bands.entries()]
      .filter(([, b]) => b.n > 100)
      .sort(([a], [b]) => a - b)
      .map(([, b]) => b.sum / b.n);
    assert.ok(rates.length >= 3, `seed ${seed}: too few speeds`);
    for (let i = 1; i < rates.length; i++) assert.ok(rates[i] > rates[i - 1], `seed ${seed}: ${rates.join(" < ")}`);
    // In proportion, not a fixed rate with a little added for speed.
    assert.ok(rates[rates.length - 1] > 4 * rates[0], `seed ${seed}: ${rates.join(" < ")}`);
  }
});

test("a braking fish holds its tail straight", () => {
  for (const seed of SEEDS) {
    run(fishAt(seed, 0), TEN_MINUTES, (s) => {
      if (s.act.kind === "brake") assert.equal(screen(s, LEVEL).fish.pose, "straight");
    });
  }
});

test("a swimming fish never stalls on one pixel", () => {
  for (const seed of SEEDS) {
    let since = 0;
    let at = "";
    run(fishAt(seed, 1.5), TEN_MINUTES, (s) => {
      const { x, y } = screen(s, LEVEL).fish;
      const here = `${x},${y}`;
      if (s.act.kind !== "swim" || here !== at) since = s.now;
      at = here;
      assert.ok(s.now - since < 1000, `seed ${seed}: stuck at ${here}`);
    });
  }
});

// --- Screen ---

test("the frame blinks only while the fish is starving", () => {
  const blinks = (hunger: number) => {
    const seen = new Set<boolean>();
    run(fishAt(1, hunger), 5000, (s) => {
      seen.add(screen(s, LEVEL).frameOn);
    });
    return seen.size === 2;
  };
  assert.equal(blinks(3.5), false);
  assert.equal(blinks(30), true);
});

test("the same seed gives the same swim", () => {
  const trace = (seed: number) => {
    const out: string[] = [];
    run(feed(fishAt(seed, 2.5)), MINUTE, (s) => {
      out.push(JSON.stringify(screen(s, LEVEL)));
    });
    return out;
  };
  assert.deepEqual(trace(7), trace(7));
  assert.notDeepEqual(trace(7), trace(8));
});

test("the screen changes only a few times a second", () => {
  for (const seed of SEEDS) {
    let changes = 0;
    let shown = "";
    run(fishAt(seed, 0), TEN_MINUTES, (s) => {
      const key = JSON.stringify(screen(s, LEVEL));
      if (key !== shown) changes++;
      shown = key;
    });
    assert.ok(changes / (TEN_MINUTES / 1000) < 12, `seed ${seed}: ${changes} changes`);
  }
});

test("a long stall moves the clock but does not throw the fish out", () => {
  let s = fishAt(5, 0);
  s = step(s, s.now + 3 * HOUR, LEVEL);
  assert.equal(level(s), 1, "three hours of hunger count");
  const { fish } = screen(s, LEVEL);
  assert.ok(fish.x >= BOX.xMin && fish.x <= BOX.xMax && fish.y >= BOX.yMin && fish.y <= BOX.yMax);
});

// --- Calling for food ---

/** Runs the app's loop for `ms`, collecting the sounds it would play, with when. */
function listen(
  s: State,
  ms: number,
  feedAt: readonly number[] = [],
  config = CONFIG,
): { state: State; heard: { at: number; sound: Sound }[] } {
  const heard: { at: number; sound: Sound }[] = [];
  const end = s.now + ms;
  const feeds = [...feedAt];
  while (s.now < end) {
    if (feeds.length > 0 && s.now - T0 >= feeds[0]) {
      feeds.shift();
      s = feed(s);
    }
    const next = advance(s, s.now + TICK, config);
    s = next.state;
    if (next.sound) heard.push({ at: s.now - T0, sound: next.sound });
  }
  return { state: s, heard };
}

test("a fed fish is quiet", () => {
  assert.deepEqual(listen(fishAt(1, 0), 30 * MINUTE).heard, []);
});

test("a fish already hungry calls at once, then again at its level's pace", () => {
  const { heard } = listen(fishAt(1, 3), 7 * MINUTE);
  assert.deepEqual(
    heard.map((h) => h.at),
    [TICK, TICK + CALL_EVERY_MS[3], TICK + 2 * CALL_EVERY_MS[3]],
  );
  assert.ok(heard.every((h) => h.sound.kind === "call" && h.sound.hunger === 3));
});

test("getting hungrier calls at once, with the more urgent sound", () => {
  // Just short of hungrier: one call now, the next on crossing the level.
  const { heard } = listen(fishAt(1, 1.99), 30 * MINUTE);
  const calls = heard.map((h) => (h.sound.kind === "call" ? h.sound.hunger : 0));
  assert.deepEqual(calls.slice(0, 2), [1, 2]);
  assert.ok(Math.abs(heard[1].at - 0.01 * LEVEL) <= TICK, `called at ${heard[1].at} ms`);
});

test("the calls grow more frequent the hungrier the fish", () => {
  for (const h of [1, 2, 3] as const) assert.ok(CALL_EVERY_MS[h + 1] < CALL_EVERY_MS[h]);
});

test("eating pops, never chimes, and resets the calls", () => {
  for (const seed of SEEDS) {
    const { heard } = listen(fishAt(seed, 3.5), 2 * MINUTE + 30_000, [10_000]);
    const pop = heard.findIndex((h) => h.sound.kind === "eat");
    assert.ok(pop > 0, `seed ${seed}: never ate`);
    // Before: the call at launch. After: one level less hungry, so the next call waits.
    assert.deepEqual(heard.slice(0, pop).map((h) => h.at), [TICK]);
    assert.ok(heard.slice(pop + 1).every((h) => h.sound.kind === "eat"), `seed ${seed}: chimed after eating`);
  }
});

test("at one hunger the fish calls for callMs, then falls silent until it gets hungrier", () => {
  // Starving calls every minute: ten calls in ten minutes, then quiet.
  const starving = listen(fishAt(1, 4), 30 * MINUTE).heard;
  assert.deepEqual(
    starving.map((h) => h.at),
    Array.from({ length: 10 }, (_, i) => TICK + i * CALL_EVERY_MS[4]),
  );
  // Silent at "very hungry", it calls again on starving.
  const config = { levelMs: LEVEL, callMs: 5 * MINUTE };
  const { heard } = listen(fishAt(1, 3.9), 0.1 * LEVEL + 1.5 * MINUTE, [], config);
  const calls = heard.map((h) => (h.sound.kind === "call" ? h.sound.hunger : 0));
  assert.deepEqual(calls, [3, 3, 4, 4]);
});

test("a new call limit counts at once, even in the middle of calling", () => {
  // Starving with a 10-minute limit: calls at 0, 1 and 2 minutes.
  let { state } = listen(fishAt(1, 4), 2.5 * MINUTE);
  // Cut to 2 minutes: already past it, so silent.
  const shorter = { levelMs: LEVEL, callMs: 2 * MINUTE };
  const quiet = listen(state, 5 * MINUTE, [], shorter);
  assert.deepEqual(quiet.heard, []);
  state = quiet.state;
  // Raised to 10 minutes again: the calls go on, up to 10 minutes from the first.
  const heard = listen(state, 10 * MINUTE).heard.map((h) => h.at);
  assert.deepEqual(heard, [7.5 * MINUTE + TICK, 8.5 * MINUTE + TICK, 9.5 * MINUTE + TICK]);
});
