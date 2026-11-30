/**
 * Screen description -> display elements: the aquarium behind, the animal
 * in front. They overlap, so each has its own z_index; with equal ones the
 * firmware draws in no fixed order.
 *
 * Each sprite is turned into XPM2 once and kept: the frames come round
 * many times a second.
 */

import { generateXpm2, type DisplayDrawParams } from "@busy-app/busy-lib";
import type { Look, Screen } from "./core.ts";
import { BACKGROUND, DOLPHIN, FISH, JELLYFISH, type Art } from "./sprites.ts";

export type Element = DisplayDrawParams["elements"][number];

function xpm(art: Art, mirrored: boolean): string {
  const grid = mirrored ? art.grid.map((row) => row.split("").reverse().join("")) : [...art.grid];
  return generateXpm2({ palette: { ...art.palette, ".": "none" }, grid });
}

export const WATER: Element = { id: "water", type: "xpmbitmap", x: 0, y: 0, z_index: 0, data: xpm(BACKGROUND, false) };

function art(look: Look): Art {
  switch (look.species) {
    case "fish":
      return FISH[look.pose];
    case "dolphin":
      return DOLPHIN[look.pose];
    case "jellyfish":
      return JELLYFISH[look.pose];
  }
}

const sprites = new Map<string, string>();

function sprite(look: Look): string {
  const mirrored = look.species !== "jellyfish" && look.facing === -1;
  const key = `${look.species}.${look.pose}.${mirrored ? "left" : "right"}`;
  let data = sprites.get(key);
  if (data === undefined) {
    data = xpm(art(look), mirrored);
    sprites.set(key, data);
  }
  return data;
}

export function animal(screen: Screen): Element {
  return { id: "animal", type: "xpmbitmap", x: screen.x, y: screen.y, z_index: 1, data: sprite(screen.look) };
}
