/**
 * The aquarium: one animal and how it swims. Pure: no device, no timers,
 * no clock. Time is the simulation's own, advanced by `step`, and chance
 * comes from a seed kept in the state, so a run is repeatable.
 *
 * Positions are in pixels, as floats; the screen rounds them. Speeds are
 * in pixels per second.
 */

export const WIDTH = 72;
export const HEIGHT = 16;

/**
 * Where an animal may be: inside the one-pixel frame, above the sand.
 * The sand reaches up to row 12 at its highest, so rows 1 to 11 are always
 * water. Right and bottom are exclusive.
 */
export const WATER = { left: 1, top: 1, right: WIDTH - 1, bottom: 12 } as const;

export type Species = "fish" | "jellyfish" | "dolphin";
export const SPECIES: readonly Species[] = ["fish", "jellyfish", "dolphin"];

export type Size = { readonly width: number; readonly height: number };
export const SIZES: Readonly<Record<Species, Size>> = {
  fish: { width: 8, height: 6 },
  jellyfish: { width: 8, height: 8 },
  dolphin: { width: 16, height: 8 },
};

export type Facing = 1 | -1;

/**
 * A swimmer's sprite: tail straight, at one end or the other of a beat,
 * or seen head-on while turning. Each species draws its own beat.
 */
export type SwimPose = "straight" | "beatA" | "beatB" | "turn";
/** A jellyfish's sprite: bell open (tentacles one way or the other) or squeezed in a pulse. */
export type JellyPose = "open" | "sway" | "squeeze";

export type Look =
  | { readonly species: "fish" | "dolphin"; readonly pose: SwimPose; readonly facing: Facing }
  | { readonly species: "jellyfish"; readonly pose: JellyPose };

/** What the screen shows: a sprite at whole pixels. */
export type Screen = { readonly look: Look; readonly x: number; readonly y: number };

type Body = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Tail beats or tentacle sway, in cycles; only the fraction matters. */
  readonly phase: number;
  /** Tail beats or sways per second, now; 0 while coasting with the tail still. */
  readonly beat: number;
};

type Goal = { readonly x: number; readonly y: number; readonly speed: number; readonly accel: number };

/**
 * What a fish or dolphin is doing. It cannot swim backwards: to reach a
 * goal behind it, it brakes, turns on the spot, then swims.
 */
type SwimAct =
  | { readonly kind: "swim"; readonly goal: Goal; readonly until: number }
  | { readonly kind: "brake"; readonly goal: Goal; readonly until: number }
  | { readonly kind: "turn"; readonly goal: Goal; readonly until: number }
  /** No thrust: a fish hovers in place, a dolphin coasts. */
  | { readonly kind: "glide"; readonly until: number };

/** A jellyfish sinks slowly and now and then squeezes its bell to rise. */
type JellyAct =
  | { readonly kind: "drift"; readonly pulseAt: number }
  | { readonly kind: "pulse"; readonly until: number };

export type State =
  | {
      readonly species: "fish" | "dolphin";
      readonly t: number;
      readonly seed: number;
      readonly body: Body;
      readonly facing: Facing;
      readonly act: SwimAct;
    }
  | {
      readonly species: "jellyfish";
      readonly t: number;
      readonly seed: number;
      readonly body: Body;
      /** The water current carrying it sideways. */
      readonly current: number;
      readonly act: JellyAct;
    };

type Range = readonly [number, number];

/** How a fish or a dolphin swims. */
type Swimmer = {
  readonly cruise: Range;
  readonly burst: Range;
  readonly accel: number;
  readonly burstAccel: number;
  readonly burstChance: number;
  readonly glideChance: number;
  readonly glideMs: Range;
  /** How far ahead the next goal is. */
  readonly reach: Range;
  /** How far up or down the next goal is, at most. */
  readonly rise: number;
  /** Share of goals ahead rather than behind. */
  readonly ahead: number;
  /** Within this distance of the goal it slows down. */
  readonly slowRadius: number;
  /** Slowing down per second, while gliding and while braking. */
  readonly glideDrag: number;
  readonly brakeDrag: number;
  readonly turnMs: number;
  /**
   * Pixels covered by one tail beat. As in real fish, the beat rate grows
   * with speed: speed / stride beats per second, at most maxBeat.
   */
  readonly stride: number;
  readonly maxBeat: number;
  /** Beats per second while gliding: a hovering fish keeps its place with slow strokes. */
  readonly hoverBeat: number;
};

/** A clownfish: short trips, quick darts, long pauses, never far from home. */
const FISH: Swimmer = {
  cruise: [2.5, 4.5],
  burst: [9, 12],
  accel: 8,
  burstAccel: 30,
  burstChance: 0.15,
  glideChance: 0.3,
  glideMs: [800, 3000],
  reach: [6, 28],
  rise: 3,
  ahead: 0.75,
  slowRadius: 5,
  glideDrag: 2.5,
  brakeDrag: 6,
  turnMs: 180,
  // 0.6 of its 8 px body, as for a real fish.
  stride: 4.8,
  maxBeat: 2.5,
  hoverBeat: 0.5,
};

/** A dolphin: always on the move, long fast passes, coasting between strokes. */
const DOLPHIN: Swimmer = {
  cruise: [6, 9],
  burst: [11, 14],
  accel: 10,
  burstAccel: 20,
  burstChance: 0.15,
  glideChance: 0.25,
  glideMs: [500, 1200],
  reach: [20, 50],
  rise: 3,
  ahead: 0.6,
  slowRadius: 8,
  glideDrag: 0.6,
  brakeDrag: 5,
  turnMs: 250,
  // 0.75 of its 16 px body.
  stride: 12,
  maxBeat: 2,
  hoverBeat: 0,
};

const SWIMMERS = { fish: FISH, dolphin: DOLPHIN } as const;

/** The fastest any animal ever swims, for tests and sanity. */
export const MAX_SPEED = Math.max(FISH.burst[1], DOLPHIN.burst[1]);

const JELLY = {
  /** Sinking, in px/s², against the drag below. */
  gravity: 0.8,
  drag: 2.5,
  /** Upward speed a pulse gives. */
  kick: [2.5, 3.5] as Range,
  pulseMs: 350,
  /** Time between pulses. */
  restMs: [1500, 4500] as Range,
  /** The current turns within this speed, and follows slowly. */
  current: 1,
  follow: 0.8,
  sway: 0.6,
} as const;

/** One integration step at most; a longer step is split. */
const SUBSTEP_MS = 25;
/** A longer gap (the app stalled) is not caught up: the animal just carries on. */
const MAX_STEP_MS = 250;
/** No swim lasts longer, whatever happens. */
const SWIM_LIMIT_MS = 15000;
const BRAKE_LIMIT_MS = 1500;
/** The slowest a swimmer goes as it reaches its goal, in px/s. */
const ARRIVE_SPEED = 1.2;

/** Where a sprite of this species may stand: top-left corner, inclusive. */
export function box(species: Species): { xMin: number; xMax: number; yMin: number; yMax: number } {
  const { width, height } = SIZES[species];
  return { xMin: WATER.left, xMax: WATER.right - width, yMin: WATER.top, yMax: WATER.bottom - height };
}

/** mulberry32: the next number in [0, 1) and the next seed. */
function random(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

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

export function start(species: Species, seed: number): State {
  const d = dice(seed >>> 0);
  const b = box(species);
  const body: Body = {
    x: d.between([b.xMin, b.xMax]),
    y: d.between([b.yMin, b.yMax]),
    vx: 0,
    vy: 0,
    phase: 0,
    beat: 0,
  };
  if (species === "jellyfish") {
    const current = d.between([-JELLY.current, JELLY.current]);
    return { species, t: 0, seed: d.seed(), body, current, act: { kind: "drift", pulseAt: d.between(JELLY.restMs) } };
  }
  const facing: Facing = d.unit() < 0.5 ? 1 : -1;
  return { species, t: 0, seed: d.seed(), body, facing, act: { kind: "glide", until: 500 } };
}

/** Advances the aquarium by `dtMs` of time. */
export function step(state: State, dtMs: number): State {
  let s = state;
  let left = clamp(dtMs, 0, MAX_STEP_MS);
  while (left > 0) {
    const h = Math.min(left, SUBSTEP_MS);
    s = s.species === "jellyfish" ? jellyStep(s, h) : swimStep(s, h);
    left -= h;
  }
  return s;
}

/** Moves a body by its speed, held inside the box: a wall stops that direction. */
function move(body: Body, species: Species, dt: number, beatHz: number): Body {
  const b = box(species);
  let { vx, vy } = body;
  const x = clamp(body.x + vx * dt, b.xMin, b.xMax);
  const y = clamp(body.y + vy * dt, b.yMin, b.yMax);
  if (x !== body.x + vx * dt) vx = 0;
  if (y !== body.y + vy * dt) vy = 0;
  return { x, y, vx, vy, phase: (body.phase + beatHz * dt) % 1, beat: beatHz };
}

type SwimState = Extract<State, { species: "fish" | "dolphin" }>;

/** Chooses what to do next, from where the animal is now. */
function nextAct(s: SwimState, d: Dice, t: number): SwimAct {
  const p = SWIMMERS[s.species];
  const b = box(s.species);
  const roll = d.unit();
  if (roll < p.glideChance) return { kind: "glide", until: t + d.between(p.glideMs) };

  const burst = roll < p.glideChance + p.burstChance;
  const way: Facing = d.unit() < p.ahead ? s.facing : s.facing === 1 ? -1 : 1;
  const reach = d.between(p.reach);
  let x = clamp(s.body.x + way * reach, b.xMin, b.xMax);
  // Against a wall: the room is the other way.
  if (Math.abs(x - s.body.x) < 3) x = clamp(s.body.x - way * reach, b.xMin, b.xMax);
  const goal: Goal = {
    x,
    y: clamp(s.body.y + d.between([-p.rise, p.rise]), b.yMin, b.yMax),
    speed: d.between(burst ? p.burst : p.cruise),
    accel: burst ? p.burstAccel : p.accel,
  };
  return headFor(goal, s.facing, s.body.x, t);
}

/** Swims to a goal ahead; a goal behind needs a turn first. */
function headFor(goal: Goal, facing: Facing, x: number, t: number): SwimAct {
  return Math.sign(goal.x - x) === -facing
    ? { kind: "brake", goal, until: t + BRAKE_LIMIT_MS }
    : { kind: "swim", goal, until: t + SWIM_LIMIT_MS };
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

function swimStep(s: SwimState, h: number): SwimState {
  const p = SWIMMERS[s.species];
  const d = dice(s.seed);
  const t = s.t + h;
  const dt = h / 1000;
  let { body, facing, act } = s;
  let beat = 0;

  switch (act.kind) {
    case "swim": {
      const dx = act.goal.x - body.x;
      const dy = act.goal.y - body.y;
      const dist = Math.hypot(dx, dy);
      // There, or just past it (no turning back for a pixel), or out of time.
      if (dist < 0.4 || (Math.sign(dx) === -facing && Math.abs(dx) < 2) || t >= act.until) {
        act = nextAct({ ...s, body }, d, t);
        break;
      }
      // Slows down near the goal, but not to a crawl: the last pixel would take seconds.
      const speed = Math.max(ARRIVE_SPEED, act.goal.speed * Math.min(1, dist / p.slowRadius));
      body = steer(body, (dx / dist) * speed, (dy / dist) * speed, act.goal.accel, dt);
      // The tail drives toward the wanted speed: a dart starts with fast beats, an arrival slows them.
      beat = Math.min(p.maxBeat, speed / p.stride);
      break;
    }
    case "brake":
      body = slowDown(body, p.brakeDrag, dt);
      if (Math.abs(body.vx) < 0.5 || t >= act.until) {
        body = { ...body, vx: 0 };
        act = { kind: "turn", goal: act.goal, until: t + p.turnMs };
      }
      break;
    case "turn":
      body = slowDown(body, p.brakeDrag, dt);
      if (t >= act.until) {
        facing = facing === 1 ? -1 : 1;
        act = { kind: "swim", goal: act.goal, until: t + SWIM_LIMIT_MS };
      }
      break;
    case "glide":
      // As in a swim: the step that picks the next act only decides, so the tail never beats into a brake.
      if (t >= act.until) {
        act = nextAct({ ...s, body }, d, t);
        break;
      }
      if (s.species === "fish") {
        // Hovering: a slow creep forward and a gentle bob, never quite still.
        const bob = 0.35 * Math.sin((2 * Math.PI * t) / 3000);
        body = steer(body, facing * 0.2, bob, 3, dt);
      } else {
        body = slowDown(body, p.glideDrag, dt);
      }
      beat = p.hoverBeat;
      break;
  }

  return { ...s, t, seed: d.seed(), body: move(body, s.species, dt, beat), facing, act };
}

type JellyState = Extract<State, { species: "jellyfish" }>;

function jellyStep(s: JellyState, h: number): JellyState {
  const d = dice(s.seed);
  const b = box("jellyfish");
  const t = s.t + h;
  const dt = h / 1000;
  let { body, current, act } = s;

  // Sinks against the drag, drifts with the current.
  const sink = Math.exp(-JELLY.drag * dt);
  body = {
    ...body,
    vx: body.vx + (current - body.vx) * Math.min(1, JELLY.follow * dt),
    vy: (body.vy + JELLY.gravity * dt) * sink,
  };

  if (act.kind === "drift") {
    const low = body.y >= b.yMax - 0.2;
    const high = body.y <= b.yMin + 0.5;
    if ((t >= act.pulseAt || low) && !high) {
      body = { ...body, vy: -d.between(JELLY.kick) };
      if (d.unit() < 0.4) current = d.between([-JELLY.current, JELLY.current]);
      act = { kind: "pulse", until: t + JELLY.pulseMs };
    } else if (t >= act.pulseAt) {
      act = { kind: "drift", pulseAt: t + 1000 };
    }
  } else if (t >= act.until) {
    act = { kind: "drift", pulseAt: t + d.between(JELLY.restMs) };
  }

  // A wall turns the current back.
  if ((body.x <= b.xMin && current < 0) || (body.x >= b.xMax && current > 0)) current = -current;

  return { ...s, t, seed: d.seed(), body: move(body, "jellyfish", dt, JELLY.sway), current, act };
}

const SWIM_BEAT: readonly SwimPose[] = ["straight", "beatA", "straight", "beatB"];

export function screen(state: State): Screen {
  const { body } = state;
  const at = { x: Math.round(body.x), y: Math.round(body.y) };
  if (state.species === "jellyfish") {
    const pose: JellyPose = state.act.kind === "pulse" ? "squeeze" : body.phase < 0.5 ? "open" : "sway";
    return { look: { species: "jellyfish", pose }, ...at };
  }
  const pose: SwimPose =
    state.act.kind === "turn" ? "turn" : body.beat === 0 ? "straight" : SWIM_BEAT[Math.floor(body.phase * 4) % 4];
  return { look: { species: state.species, pose, facing: state.facing }, ...at };
}

/** Two screens look the same: nothing to send. */
export function sameScreen(a: Screen, b: Screen): boolean {
  const facing = (look: Look): number => (look.species === "jellyfish" ? 0 : look.facing);
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.look.species === b.look.species &&
    a.look.pose === b.look.pose &&
    facing(a.look) === facing(b.look)
  );
}
