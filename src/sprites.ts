/**
 * Pixel art, as character grids. Swimmers face right here; the view
 * mirrors them to face left. "." is always transparent.
 *
 * The straight fish, the dolphin and the open jellyfish are invizabel's
 * originals; the other poses are drawn from them.
 */

import { HEIGHT, WIDTH, type JellyPose, type SwimPose } from "./core.ts";

export type Art = { readonly palette: Readonly<Record<string, string>>; readonly grid: readonly string[] };

const CLOWNFISH = { a: "#DF7126", b: "#FFFFFF" };
/** The tail on the far side of the body: in shadow, and on LEDs dimmer. */
const FAR_SIDE = { ...CLOWNFISH, c: "#7A3A12" };

export const FISH: Readonly<Record<SwimPose, Art>> = {
  straight: {
    palette: CLOWNFISH,
    grid: [
      "....aa..",
      "aa.aaba.",
      "abababaa",
      "ababbaaa",
      "aa.abaa.",
      "....aa..",
    ],
  },
  // A fish beats its tail from side to side. Seen from the side, the fin is
  // broad in mid-beat (straight) and edge-on at either end: narrow, and
  // darker on the far side, half behind the body.
  beatA: {
    palette: CLOWNFISH,
    grid: [
      "....aa..",
      ".a.aaba.",
      ".aababaa",
      ".aabbaaa",
      ".a.abaa.",
      "....aa..",
    ],
  },
  beatB: {
    palette: FAR_SIDE,
    grid: [
      "....aa..",
      ".c.aaba.",
      ".cababaa",
      ".cabbaaa",
      ".c.abaa.",
      "....aa..",
    ],
  },
  // Seen head-on, halfway through a turn.
  turn: {
    palette: CLOWNFISH,
    grid: [
      "...aa...",
      "..abba..",
      "..aaaa..",
      "..abba..",
      "..aaaa..",
      "...aa...",
    ],
  },
};

const GREY = { a: "#9BADB7", b: "#639BFF", c: "#FFFFFF" };

export const DOLPHIN: Readonly<Record<SwimPose, Art>> = {
  straight: {
    palette: GREY,
    grid: [
      ".......aaa......",
      "....aaaaaaaaaa..",
      "aa.aaaaaaaabcaa.",
      "aaaaaaaaaaabbaaa",
      "aaaaaaaaaaaaaaaa",
      "aa.aaaaaaaaaaaa.",
      "....aaaaaaaaaa..",
      ".......aaa......",
    ],
  },
  // A dolphin, unlike a fish, beats its flukes up and down.
  beatA: {
    palette: GREY,
    grid: [
      ".......aaa......",
      "aa..aaaaaaaaaa..",
      "aa.aaaaaaaabcaa.",
      "aaaaaaaaaaabbaaa",
      "aaaaaaaaaaaaaaaa",
      "...aaaaaaaaaaaa.",
      "....aaaaaaaaaa..",
      ".......aaa......",
    ],
  },
  beatB: {
    palette: GREY,
    grid: [
      ".......aaa......",
      "....aaaaaaaaaa..",
      "...aaaaaaaabcaa.",
      "aaaaaaaaaaabbaaa",
      "aaaaaaaaaaaaaaaa",
      "aa.aaaaaaaaaaaa.",
      "aa..aaaaaaaaaa..",
      ".......aaa......",
    ],
  },
  turn: {
    palette: GREY,
    grid: [
      ".......aa.......",
      "......aaaa......",
      ".....aaaaaa.....",
      ".....baaaab.....",
      ".....aaaaaa.....",
      ".....aaaaaa.....",
      "......aaaa......",
      ".......aa.......",
    ],
  },
};

const PINK = { a: "#D77BBA" };

export const JELLYFISH: Readonly<Record<JellyPose, Art>> = {
  open: {
    palette: PINK,
    grid: [
      ".aaaaaa.",
      "aaaaaaaa",
      "aaaaaaaa",
      ".aaaaaa.",
      ".a..a.a.",
      "..a.a..a",
      "a.a..a..",
      ".a......",
    ],
  },
  sway: {
    palette: PINK,
    grid: [
      ".aaaaaa.",
      "aaaaaaaa",
      "aaaaaaaa",
      ".aaaaaa.",
      ".a.a..a.",
      "a..a.a..",
      ".a..a..a",
      "...a....",
    ],
  },
  // The bell squeezed narrow, the tentacles trailing straight behind.
  squeeze: {
    palette: PINK,
    grid: [
      "..aaaa..",
      ".aaaaaa.",
      ".aaaaaa.",
      "..aaaa..",
      "..a..a..",
      ".a.aa.a.",
      ".a.a..a.",
      "..a..a..",
    ],
  },
};

/** The aquarium: water in a green frame, a wavy sand bed along the bottom. */
export const BACKGROUND: Art = (() => {
  const grid: string[] = [];
  for (let y = 0; y < HEIGHT; y++) {
    let row = "";
    for (let x = 0; x < WIDTH; x++) {
      const height = 2 + Math.round(Math.sin(x * 0.16));
      const surface = HEIGHT - 1 - height;
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) row += "f";
      else if (y < surface) row += "w";
      else if (y === surface) row += "l";
      else if (y === HEIGHT - 2 && height >= 3) row += "d";
      else row += "s";
    }
    grid.push(row);
  }
  return { palette: { w: "#0000FF", f: "#00FF00", s: "#D2B48C", l: "#E1C8A5", d: "#BE9669" }, grid };
})();
