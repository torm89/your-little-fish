/**
 * Screen description -> display elements: the water behind, the frame
 * around it, the pellets, the fish in front. They overlap, so each has its
 * own z_index; with equal ones the firmware draws in no fixed order.
 *
 * Every id keeps its type for good: the firmware refuses a draw that
 * changes the type behind an id. A pellet slot with no pellet is sent
 * transparent.
 */

import { generateXpm2, type DisplayDrawParams } from "@busy-app/busy-lib";
import { HEIGHT, MAX_PELLETS, WIDTH, type Hunger, type Screen, type SwimPose, type Facing } from "./core.ts";
import { BACKGROUND, FISH, type Art } from "./sprites.ts";

export type Element = DisplayDrawParams["elements"][number];

const NONE = "#00000000";
const PELLET = "#FFE066FF";

/** Fed green as in the original, then the alarm colors of Alerter. Starving blinks red. */
export const FRAME: Readonly<Record<Hunger, string>> = {
  0: "#00FF00FF",
  1: "#FFC800FF",
  2: "#FF6A00FF",
  3: "#FF1A1AFF",
  4: "#FF1A1AFF",
};

function xpm(art: Art, mirrored: boolean): string {
  const grid = mirrored ? art.grid.map((row) => row.split("").reverse().join("")) : [...art.grid];
  return generateXpm2({ palette: { ...art.palette, ".": "none" }, grid });
}

/** Never changes: the app sends it once. */
export const WATER: Element = { id: "water", type: "xpmbitmap", x: 0, y: 0, z_index: 0, data: xpm(BACKGROUND, false) };

/** Each fish sprite turned into XPM2 once: the frames come round many times a second. */
const sprites = new Map<string, string>();

function sprite(pose: SwimPose, facing: Facing): string {
  const key = `${pose}.${facing}`;
  let data = sprites.get(key);
  if (data === undefined) {
    data = xpm(FISH[pose], facing === -1);
    sprites.set(key, data);
  }
  return data;
}

/** Everything but the water, in a fixed order and number. */
export function elements(screen: Screen): Element[] {
  const out: Element[] = [
    {
      id: "frame",
      type: "rectangle",
      x: 0,
      y: 0,
      z_index: 1,
      width: WIDTH,
      height: HEIGHT,
      fill: "none",
      border_width: 1,
      border_color: screen.frameOn ? FRAME[screen.hunger] : NONE,
    },
  ];
  for (let i = 0; i < MAX_PELLETS; i++) {
    const p = screen.pellets[i];
    out.push({
      id: `pellet${i}`,
      type: "rectangle",
      x: p ? p.x : 0,
      y: p ? p.y : 0,
      z_index: 2 + i,
      width: 2,
      height: 2,
      fill: "solid",
      fill_colors: [p ? PELLET : NONE],
      border_width: 0,
    });
  }
  const { fish } = screen;
  out.push({ id: "fish", type: "xpmbitmap", x: fish.x, y: fish.y, z_index: 2 + MAX_PELLETS, data: sprite(fish.pose, fish.facing) });
  return out;
}
