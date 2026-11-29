import { CALENDAR } from '@silicon-empire/game-data';
import { careerDate } from '@silicon-empire/simulation';
import type { World } from '@silicon-empire/simulation';

/** Tiles of scenery drawn around the land: a sidewalk, a two-lane road, then fields. */
export const RING_TILES = 8;

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

/** Decorations of a field tile. */
export const DECOR = { tree: 0, pine: 1, bush: 2, flowers: 3, rock: 4, grass: 5 } as const;

/** Northern seasons: December to February is winter. */
export function seasonOfMonth(month: number): Season {
  return SEASONS[Math.floor(((month + 1) % 12) / 3)] ?? 'winter';
}

/** Season at the current date: the career calendar, or months counted from January elsewhere. */
export function seasonOf(world: World): Season {
  const career = world.progress.career;
  const month = career ? careerDate(career, world.tick).month : Math.floor(world.tick / CALENDAR.monthTicks) % 12;
  return seasonOfMonth(month);
}

/** Stable pseudo-random value of a tile, from 0 to 1. The scenery looks the same in every game. */
function noise(x: number, y: number): number {
  let value = Math.imul(x, 374_761_393) + Math.imul(y, 668_265_263);
  value = Math.imul(value ^ (value >>> 13), 1_274_126_177);
  return ((value ^ (value >>> 16)) >>> 0) / 4_294_967_296;
}

/** Decoration of a field tile, if any: about one tile in nine. */
export function decorAt(x: number, y: number): number | null {
  const draw = noise(x, y);
  if (draw > 0.11) return null;
  if (draw < 0.035) return DECOR.tree;
  if (draw < 0.05) return DECOR.pine;
  if (draw < 0.07) return DECOR.bush;
  if (draw < 0.085) return DECOR.flowers;
  if (draw < 0.095) return DECOR.rock;
  return DECOR.grass;
}
