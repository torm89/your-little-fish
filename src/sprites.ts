/**
 * Pixel art, as character grids. The fish faces right here; the view
 * mirrors it to face left. "." is always transparent.
 *
 * The straight fish is invizabel's original; the other poses are drawn
 * from it.
 */

import { HEIGHT, sandTop, WIDTH, type SwimPose } from "./core.ts";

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

/**
 * The aquarium: water over a wavy sand bed. The outer ring is dark: the
 * frame is drawn over it, and shows through it when the frame blinks off.
 */
export const BACKGROUND: Art = (() => {
  const grid: string[] = [];
  for (let y = 0; y < HEIGHT; y++) {
    let row = "";
    for (let x = 0; x < WIDTH; x++) {
      const top = sandTop(x);
      if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) row += "k";
      else if (y < top) row += "w";
      else if (y === top) row += "l";
      else if (y === HEIGHT - 2 && top <= HEIGHT - 4) row += "d";
      else row += "s";
    }
    grid.push(row);
  }
  return { palette: { w: "#0000FF", k: "#000000", s: "#D2B48C", l: "#E1C8A5", d: "#BE9669" }, grid };
})();
