/**
 * The aquarium: a clownfish that gets hungry, food you drop in, and how the
 * fish swims. Pure: no device, no timers. Time comes in as wall-clock
 * milliseconds, and chance from a seed kept in the state, so a run is
 * repeatable.
 *
 * Positions are in pixels, as floats; the screen rounds them. Speeds are
 * in pixels per second.
 */

import type { Config } from "./config.ts";

export const WIDTH = 72;
export const HEIGHT = 16;

/** The top row of sand in column x: a gentle wave, 1 to 3 pixels high. */
export function sandTop(x: number): number {
  return HEIGHT - 1 - (2 + Math.round(Math.sin(x * 0.16)));
}

/**
 * Where the fish may be: inside the one-pixel frame, above the sand. The
 * sand reaches up to row 12 at its highest, so rows 1 to 11 are always
 * water. Right and bottom are exclusive.
 */
export const WATER = { left: 1, top: 1, right: WIDTH - 1, bottom: 12 } as const;

export const FISH_SIZE = { width: 8, height: 6 } as const;

/** Where the fish may stand: its sprite's top-left corner, inclusive. */
export const BOX = {
  xMin: WATER.left,
  xMax: WATER.right - FISH_SIZE.width,
  yMin: WATER.top,
  yMax: WATER.bottom - FISH_SIZE.height,
} as const;

export type Facing = 1 | -1;

/**
 * The fish's sprite: tail broad, at one end or the other of a beat, or seen
 * head-on while turning.
 */
export type SwimPose = "straight" | "beatA" | "beatB" | "turn";

/**
 * How hungry the fish is: 0 fed, then hungry, hungrier, very hungry, and
 * 4 starving. Hunger grows one level every `levelMs`; each pellet eaten
 * takes one level off.
 */
export type Hunger = 0 | 1 | 2 | 3 | 4;
export const STARVING = 4;

/**
 * Hunger, as a level with its fraction, from the time it was last zero.
 * One number, `zeroAt`, is all there is to keep: it lives on across
 * launches, and the time the app was closed counts too.
 */
export function hungerAt(zeroAt: number, now: number, levelMs: number): number {
  return clamp((now - zeroAt) / levelMs, 0, STARVING);
}

export function hungerLevel(hunger: number): Hunger {
  return Math.min(STARVING, Math.floor(hunger)) as Hunger;
}

/**
 * `zeroAt` after a pellet: one level less hungry. Hunger stops at starving,
 * so time spent there is not owed back, and never goes below zero.
 */
export function eat(zeroAt: number, now: number, levelMs: number): number {
  return Math.min(now, Math.max(zeroAt, now - STARVING * levelMs) + levelMs);
}

/** A fed fish turns food down; from "hungry" on, it eats. */
const eats = (hunger: number): boolean => hungerLevel(hunger) >= 1;

/** A pellet of food, by its centre. It sinks, lands on the sand and dissolves there. */
export type Pellet = { readonly x: number; readonly y: number; readonly landedAt: number | null };

/** No more pellets in the water at once: a pressed button beyond this does nothing. */
export const MAX_PELLETS = 5;
const SINK = 1;
/** Pellets fall in this far from the walls. */
const DROP_MARGIN = 8;
/** On the sand a pellet lasts this long, then is gone. */
const DISSOLVE_MS = 4000;
/** The mouth eats a pellet this close. */
const BITE = 1.5;

/** What the screen shows, in whole pixels. */
export type Screen = {
  readonly fish: { readonly pose: SwimPose; readonly facing: Facing; readonly x: number; readonly y: number };
  /** Top-left corners of 2×2 pellets. */
  readonly pellets: readonly { readonly x: number; readonly y: number }[];
  readonly hunger: Hunger;
  /** The frame is lit; it blinks only while the fish is starving. */
  readonly frameOn: boolean;
};

type Body = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Tail beats, in cycles; only the fraction matters. */
  readonly phase: number;
  /** Tail beats per second, now; 0 while coasting with the tail still. */
  readonly beat: number;
};

type Goal = { readonly x: number; readonly y: number; readonly speed: number; readonly accel: number };

/** Where a swim leads: a fixed spot, or after the nearest pellet. */
type Aim = { readonly kind: "goal"; readonly goal: Goal } | { readonly kind: "food" };

/**
 * What the fish is doing. It cannot swim backwards: to go somewhere behind
 * it, it brakes, turns on the spot, then swims.
 */
type Act =
  | { readonly kind: "swim"; readonly aim: Aim; readonly until: number }
  | { readonly kind: "brake"; readonly aim: Aim; readonly until: number }
  | { readonly kind: "turn"; readonly aim: Aim; readonly until: number }
  /** Hovering: a slow creep forward and a gentle bob. */
  | { readonly kind: "hover"; readonly until: number };

export type State = {
  /** Wall-clock time of the state, ms. */
  readonly now: number;
  readonly seed: number;
  readonly body: Body;
  readonly facing: Facing;
  readonly act: Act;
  readonly pellets: readonly Pellet[];
  /** When hunger was last zero; see hungerAt. */
  readonly zeroAt: number;
  /** Pellets eaten so far: the app saves `zeroAt` when it grows. */
  readonly meals: number;
  /**
   * The hunger the fish last called out at, since when, and when it calls
   * again; see advance.
   */
  readonly call: { readonly hunger: Hunger; readonly since: number; readonly nextAt: number };
};

/**
 * A sound to play once: the pop of a pellet eaten, or the fish calling for
 * food, the same note as the Alerter's chimes, more urgent the hungrier.
 */
export type Sound = { readonly kind: "eat" } | { readonly kind: "call"; readonly hunger: Exclude<Hunger, 0> };

export function soundPath(sound: Sound): string {
  return sound.kind === "eat" ? "sounds/eat.snd" : `sounds/hungry-${sound.hunger}.snd`;
}

/**
 * How often a hungry fish calls: at once on getting hungrier, then again
 * this often, until it is fed or has called for `callMs` at this hunger.
 * A fed fish is quiet.
 */
export const CALL_EVERY_MS: Readonly<Record<Hunger, number>> = {
  0: Infinity,
  1: 30 * 60_000,
  2: 10 * 60_000,
  3: 3 * 60_000,
  4: 60_000,
};

type Range = readonly [number, number];

/** How the fish swims at a given hunger: a fed fish darts about, a starving one lies low. */
type Mood = {
  readonly speed: number;
  readonly burstChance: number;
  readonly hoverChance: number;
  readonly hoverMs: Range;
  /** 0 swims anywhere, 1 keeps to the bottom. */
  readonly depth: number;
};

const MOODS: Readonly<Record<Hunger, Mood>> = {
  0: { speed: 1.2, burstChance: 0.2, hoverChance: 0.25, hoverMs: [600, 2000], depth: 0 },
  1: { speed: 1, burstChance: 0.15, hoverChance: 0.3, hoverMs: [800, 3000], depth: 0 },
  2: { speed: 0.75, burstChance: 0.06, hoverChance: 0.45, hoverMs: [1200, 4500], depth: 0.3 },
  3: { speed: 0.5, burstChance: 0, hoverChance: 0.6, hoverMs: [1600, 6000], depth: 0.6 },
  4: { speed: 0.35, burstChance: 0, hoverChance: 0.8, hoverMs: [2400, 9000], depth: 1 },
};

/** A clownfish: short trips, quick darts, pauses, never far from home. */
const FISH = {
  cruise: [2.5, 4.5] as Range,
  burst: [9, 12] as Range,
  accel: 8,
  burstAccel: 30,
  /** How far ahead the next goal is. */
  reach: [6, 28] as Range,
  /** How far up or down the next goal is, at most. */
  rise: 3,
  /** Share of goals ahead rather than behind. */
  ahead: 0.75,
  /** Within this distance of the goal it slows down. */
  slowRadius: 5,
  brakeDrag: 6,
  turnMs: 180,
  /**
   * Pixels covered by one tail beat: 0.6 of its 8 px body, as for a real
   * fish. So the beat rate grows with speed: speed / stride per second.
   */
  stride: 4.8,
  maxBeat: 2.5,
  /** Beats per second while hovering, fed; a hungry fish moves less. */
  hoverBeat: 0.5,
} as const;

/**
 * Food is worth hurrying for: a fed fish gives chase at this speed. A
 * hungrier one is weaker, but never below CHASE_FLOOR of it.
 */
const CHASE: Goal = { x: 0, y: 0, speed: 8, accel: 25 };
const CHASE_FLOOR = 0.75;
const CHASE_SLOW_RADIUS = 2;

/** The fastest the fish ever swims, for tests and sanity. */
export const MAX_SPEED = Math.max(FISH.burst[1], CHASE.speed) * MOODS[0].speed;

/** One integration step at most; a longer step is split. */
const SUBSTEP_MS = 25;
/** A longer gap (the app stalled) is not caught up: the fish just carries on. */
const MAX_STEP_MS = 250;
/** No swim lasts longer, whatever happens. */
const SWIM_LIMIT_MS = 15000;
const BRAKE_LIMIT_MS = 1500;
/** The slowest the fish goes as it reaches its goal, in px/s. */
const ARRIVE_SPEED = 1.2;
const BLINK_MS = 500;

/** mulberry32: the next number in [0, 1) and the next seed. */
function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** The random source for one step: draws numbers and remembers the seed it ends at. */
function dice(seed: number) {
  let s = seed;
  const unit = (): number => {
    const [r, next] = random(s);
    s = next;
    return r;
  };
  return {
    unit,
    between: ([lo, hi]: Range): number => lo + unit() * (hi - lo),
    seed: () => s,
  };
}
type Dice = ReturnType<typeof dice>;

export function start(seed: number, now: number, zeroAt: number): State {
  const d = dice(seed >>> 0);
  const body: Body = {
    x: d.between([BOX.xMin, BOX.xMax]),
    y: d.between([BOX.yMin, BOX.yMax]),
    vx: 0,
    vy: 0,
    phase: 0,
    beat: 0,
  };
  const facing: Facing = d.unit() < 0.5 ? 1 : -1;
  return {
    now,
    seed: d.seed(),
    body,
    facing,
    act: { kind: "hover", until: now + 500 },
    pellets: [],
    zeroAt,
    meals: 0,
    // As if fed: a fish already hungry at launch calls at once.
    call: { hunger: 0, since: now, nextAt: Infinity },
  };
}

/** A pellet falls in at a random spot along the top, unless the water already holds enough. */
export function feed(state: State): State {
  if (state.pellets.length >= MAX_PELLETS) return state;
  const d = dice(state.seed);
  const pellet: Pellet = { x: d.between([DROP_MARGIN, WIDTH - DROP_MARGIN]), y: WATER.top + 0.5, landedAt: null };
  return { ...state, seed: d.seed(), pellets: [...state.pellets, pellet] };
}

/** Advances the aquarium to wall-clock time `now`. */
export function step(state: State, now: number, levelMs: number): State {
  let s = state;
  let left = clamp(now - state.now, 0, MAX_STEP_MS);
  while (left > 0) {
    const h = Math.min(left, SUBSTEP_MS);
    s = substep(s, s.now + h, levelMs);
    left -= h;
  }
  // The physics catch up at most MAX_STEP_MS; the clock, and so hunger, always.
  return { ...s, now };
}

/** The point just in front of the head. */
function mouth(body: Body, facing: Facing): { x: number; y: number } {
  return { x: facing === 1 ? body.x + FISH_SIZE.width : body.x, y: body.y + FISH_SIZE.height / 2 };
}

/** A pellet the mouth can still get to: sinking, and not yet below the fish's reach. */
function reachable(p: Pellet): boolean {
  return p.landedAt === null && p.y <= BOX.yMax + FISH_SIZE.height / 2 + BITE;
}

function nearestFood(s: State): Pellet | null {
  const m = mouth(s.body, s.facing);
  let best: Pellet | null = null;
  let bestDist = Infinity;
  for (const p of s.pellets) {
    if (!reachable(p)) continue;
    const dist = Math.hypot(p.x - m.x, p.y - m.y);
    if (dist < bestDist) {
      best = p;
      bestDist = dist;
    }
  }
  return best;
}

/** Where the fish stands to bite a pellet, and which way it then faces. */
function biteSpot(p: Pellet, body: Body, facing: Facing): { goal: Goal; side: Facing } {
  const centre = body.x + FISH_SIZE.width / 2;
  const side: Facing = p.x > centre ? 1 : p.x < centre ? -1 : facing;
  const x = side === 1 ? p.x - FISH_SIZE.width : p.x;
  return {
    goal: { ...CHASE, x: clamp(x, BOX.xMin, BOX.xMax), y: clamp(p.y - FISH_SIZE.height / 2, BOX.yMin, BOX.yMax) },
    side,
  };
}

/** Chooses what to do next, from where the fish is and how hungry it is. */
function nextAct(s: State, body: Body, d: Dice, t: number, hunger: number): Act {
  if (eats(hunger) && s.pellets.some(reachable)) return { kind: "swim", aim: { kind: "food" }, until: t + SWIM_LIMIT_MS };

  const mood = MOODS[hungerLevel(hunger)];
  const roll = d.unit();
  if (roll < mood.hoverChance) return { kind: "hover", until: t + d.between(mood.hoverMs) };

  const burst = roll < mood.hoverChance + mood.burstChance;
  const way: Facing = d.unit() < FISH.ahead ? s.facing : s.facing === 1 ? -1 : 1;
  const reach = d.between(FISH.reach);
  let x = clamp(body.x + way * reach, BOX.xMin, BOX.xMax);
  // Against a wall: the room is the other way.
  if (Math.abs(x - body.x) < 3) x = clamp(body.x - way * reach, BOX.xMin, BOX.xMax);
  const free = clamp(body.y + d.between([-FISH.rise, FISH.rise]), BOX.yMin, BOX.yMax);
  const goal: Goal = {
    x,
    y: free + (BOX.yMax - free) * mood.depth,
    speed: d.between(burst ? FISH.burst : FISH.cruise) * mood.speed,
    accel: burst ? FISH.burstAccel : FISH.accel,
  };
  return Math.sign(goal.x - body.x) === -s.facing
    ? { kind: "brake", aim: { kind: "goal", goal }, until: t + BRAKE_LIMIT_MS }
    : { kind: "swim", aim: { kind: "goal", goal }, until: t + SWIM_LIMIT_MS };
}

/** Speed changes toward a wanted speed, by at most `accel × dt`. */
function steer(body: Body, wantX: number, wantY: number, accel: number, dt: number): Body {
  const dx = wantX - body.vx;
  const dy = wantY - body.vy;
  const need = Math.hypot(dx, dy);
  const k = need > accel * dt ? (accel * dt) / need : 1;
  return { ...body, vx: body.vx + dx * k, vy: body.vy + dy * k };
}

function slowDown(body: Body, drag: number, dt: number): Body {
  const k = Math.exp(-drag * dt);
  return { ...body, vx: body.vx * k, vy: body.vy * k };
}

/** Moves the body by its speed, held inside the box: a wall stops that direction. */
function move(body: Body, dt: number, beat: number): Body {
  let { vx, vy } = body;
  const x = clamp(body.x + vx * dt, BOX.xMin, BOX.xMax);
  const y = clamp(body.y + vy * dt, BOX.yMin, BOX.yMax);
  if (x !== body.x + vx * dt) vx = 0;
  if (y !== body.y + vy * dt) vy = 0;
  return { x, y, vx, vy, phase: (body.phase + beat * dt) % 1, beat };
}

/** Pellets sink, land on the sand, and dissolve there. */
function sinkPellets(pellets: readonly Pellet[], t: number, dt: number): Pellet[] {
  const out: Pellet[] = [];
  for (const p of pellets) {
    if (p.landedAt !== null) {
      if (t - p.landedAt < DISSOLVE_MS) out.push(p);
      continue;
    }
    // The pellet's lower row rests on the row above the sand.
    const floor = sandTop(Math.round(p.x)) - 1;
    const y = p.y + SINK * dt;
    out.push(y >= floor ? { x: p.x, y: floor, landedAt: t } : { ...p, y });
  }
  return out;
}

function substep(s: State, t: number, levelMs: number): State {
  const d = dice(s.seed);
  const dt = (t - s.now) / 1000;
  const hunger = hungerAt(s.zeroAt, t, levelMs);
  const mood = MOODS[hungerLevel(hunger)];
  let { body, facing, act } = s;
  let beat = 0;

  // A step that picks the next act only decides: the tail never beats into a brake.
  switch (act.kind) {
    case "swim": {
      let goal: Goal;
      let slowRadius: number = FISH.slowRadius;
      if (act.aim.kind === "food") {
        const food = eats(hunger) ? nearestFood(s) : null;
        if (food === null) {
          act = nextAct(s, body, d, t, hunger);
          break;
        }
        const spot = biteSpot(food, body, facing);
        if (spot.side !== facing) {
          act = { kind: "brake", aim: act.aim, until: t + BRAKE_LIMIT_MS };
          break;
        }
        goal = { ...spot.goal, speed: CHASE.speed * Math.max(CHASE_FLOOR, mood.speed) };
        slowRadius = CHASE_SLOW_RADIUS;
      } else {
        goal = act.aim.goal;
        // Food in the water beats any plan.
        if (eats(hunger) && s.pellets.some(reachable)) {
          act = nextAct(s, body, d, t, hunger);
          break;
        }
      }
      const dx = goal.x - body.x;
      const dy = goal.y - body.y;
      const dist = Math.hypot(dx, dy);
      // There, or just past it (no turning back for a pixel), or out of time.
      if (act.aim.kind === "goal" && (dist < 0.4 || (Math.sign(dx) === -facing && Math.abs(dx) < 2) || t >= act.until)) {
        act = nextAct(s, body, d, t, hunger);
        break;
      }
      if (dist < 0.1) {
        body = slowDown(body, FISH.brakeDrag, dt);
        break;
      }
      // Slows down near the goal, but not to a crawl: the last pixel would take seconds.
      const speed = Math.max(ARRIVE_SPEED, goal.speed * Math.min(1, dist / slowRadius));
      body = steer(body, (dx / dist) * speed, (dy / dist) * speed, goal.accel, dt);
      // The tail drives toward the wanted speed: a dart starts with fast beats, an arrival slows them.
      beat = Math.min(FISH.maxBeat, speed / FISH.stride);
      break;
    }
    case "brake":
      body = slowDown(body, FISH.brakeDrag, dt);
      if (Math.abs(body.vx) < 0.5 || t >= act.until) {
        body = { ...body, vx: 0 };
        act = { kind: "turn", aim: act.aim, until: t + FISH.turnMs };
      }
      break;
    case "turn":
      body = slowDown(body, FISH.brakeDrag, dt);
      if (t >= act.until) {
        facing = facing === 1 ? -1 : 1;
        act = { kind: "swim", aim: act.aim, until: t + SWIM_LIMIT_MS };
      }
      break;
    case "hover": {
      if (t >= act.until || (eats(hunger) && s.pellets.some(reachable))) {
        act = nextAct(s, body, d, t, hunger);
        break;
      }
      const bob = 0.35 * mood.speed * Math.sin((2 * Math.PI * t) / 3000);
      body = steer(body, facing * 0.2 * mood.speed, bob, 3, dt);
      beat = FISH.hoverBeat * mood.speed;
      break;
    }
  }

  body = move(body, dt, beat);

  // A hungry fish bites any pellet at its mouth, chasing or not.
  let pellets = sinkPellets(s.pellets, t, dt);
  let { zeroAt, meals } = s;
  if (eats(hungerAt(zeroAt, t, levelMs))) {
    const m = mouth(body, facing);
    const bitten = pellets.findIndex((p) => reachable(p) && Math.hypot(p.x - m.x, p.y - m.y) <= BITE);
    if (bitten >= 0) {
      pellets = pellets.filter((_, i) => i !== bitten);
      zeroAt = eat(zeroAt, t, levelMs);
      meals++;
    }
  }

  return { now: t, seed: d.seed(), body, facing, act, pellets, zeroAt, meals, call: s.call };
}

/**
 * Steps the aquarium to `now`, and says what to play: the pop of a pellet
 * eaten, or the fish calling for food. Like an Alerter alarm, the calls at
 * one hunger last `callMs`, then the fish falls silent until it gets
 * hungrier. A meal also starts the calls over, but never chimes.
 */
export function advance(state: State, now: number, config: Config): { state: State; sound: Sound | null } {
  const next = step(state, now, config.levelMs);
  const hunger = hungerLevel(hungerAt(next.zeroAt, now, config.levelMs));
  const ate = next.meals !== state.meals;
  const { call: last } = state;
  const changed = hunger !== last.hunger;
  // From `since`, not a stored deadline: a new callMs counts at once.
  const repeats = !changed && now >= last.nextAt && now < last.since + config.callMs;
  const calls = hunger !== 0 && !ate && (hunger > last.hunger || repeats);
  const every = CALL_EVERY_MS[hunger];
  const call = changed
    ? { hunger, since: now, nextAt: now + every }
    : calls
      ? { ...last, nextAt: now + every }
      : last;
  const sound: Sound | null = ate ? { kind: "eat" } : calls ? { kind: "call", hunger } : null;
  return { state: { ...next, call }, sound };
}

const SWIM_BEAT: readonly SwimPose[] = ["straight", "beatA", "straight", "beatB"];

export function screen(state: State, levelMs: number): Screen {
  const { body } = state;
  const hunger = hungerLevel(hungerAt(state.zeroAt, state.now, levelMs));
  const pose: SwimPose =
    state.act.kind === "turn" ? "turn" : body.beat === 0 ? "straight" : SWIM_BEAT[Math.floor(body.phase * 4) % 4];
  return {
    fish: { pose, facing: state.facing, x: Math.round(body.x), y: Math.round(body.y) },
    pellets: state.pellets.map((p) => ({ x: Math.round(p.x - 1), y: Math.round(p.y - 1) })),
    hunger,
    frameOn: hunger < STARVING || Math.floor(state.now / BLINK_MS) % 2 === 0,
  };
}
