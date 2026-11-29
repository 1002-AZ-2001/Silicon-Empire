/**
 * Shapes shared by the world and town maps: smooth closed outlines through hand-placed points.
 * All drawings are original and stylised; they are not survey maps.
 */

type Point = readonly [number, number];

/** Closed Catmull-Rom spline through the points, as cubic Bézier segments of an SVG path. */
export function smoothPath(points: readonly Point[], tension = 0.5): string {
  const count = points.length;
  if (count < 3) return '';
  const at = (index: number) => points[(index + count) % count]!;
  const format = (value: number) => value.toFixed(2);
  let path = `M${format(at(0)[0])},${format(at(0)[1])}`;
  for (let index = 0; index < count; index++) {
    const [x0, y0] = at(index - 1);
    const [x1, y1] = at(index);
    const [x2, y2] = at(index + 1);
    const [x3, y3] = at(index + 2);
    const c1x = x1 + (x2 - x0) * tension / 3;
    const c1y = y1 + (y2 - y0) * tension / 3;
    const c2x = x2 - (x3 - x1) * tension / 3;
    const c2y = y2 - (y3 - y1) * tension / 3;
    path += ` C${format(c1x)},${format(c1y)} ${format(c2x)},${format(c2y)} ${format(x2)},${format(y2)}`;
  }
  return `${path}Z`;
}

/** Stylised continents in a 100 × 60 equirectangular frame (x eastward, y southward). */
export const CONTINENTS: readonly (readonly Point[])[] = [
  // North and Central America.
  [[3, 11], [8, 7.5], [15, 6], [22, 5], [29, 5.5], [34, 8], [35, 11], [32, 14], [30, 17.5], [28, 20.5], [26, 23], [25.5, 26.5],
    [23.5, 25.5], [21, 25.5], [19.5, 28], [21.5, 31], [24.5, 33.5], [26, 35.5], [24, 35], [20, 32.5], [16, 29.5], [13, 25],
    [10.5, 20], [8, 15.5], [5, 13]],
  // Greenland.
  [[37, 3], [43, 2.5], [45, 5], [42, 9], [38.5, 8]],
  // South America.
  [[25.5, 35.5], [30, 34.5], [35, 36.5], [39.5, 39.5], [39, 43.5], [36, 47.5], [33, 52], [30.5, 57], [28.5, 55.5], [28.5, 50],
    [27, 45], [24.5, 40]],
  // Great Britain and Ireland.
  [[43, 10.5], [44.6, 10], [45, 13.5], [43.4, 14.6], [42.4, 12.6]],
  // Europe.
  [[45.5, 11], [48, 8.5], [52, 7], [56, 7.5], [60, 9], [60.5, 13], [58.5, 17.5], [57, 20], [54, 21.5], [51.5, 20.5], [49.5, 22],
    [47, 21.5], [45, 19.5], [46, 16.5], [44.5, 14.5]],
  // Africa.
  [[44.5, 23.5], [49, 22.8], [54, 23.5], [57.5, 26], [61.5, 29.5], [60, 35], [58, 41], [55.5, 47], [52.5, 50], [50, 46], [48.5, 39],
    [46, 33], [43.5, 28.5]],
  // Asia, with the Arabian and Indian peninsulas.
  [[60.5, 9], [67, 6.5], [76, 5], [85, 5.5], [93, 7], [97.5, 10.5], [96, 14], [91.5, 16], [89, 19.5], [86, 23.5], [82.5, 27.5],
    [79, 30.5], [75.5, 29.5], [72.5, 32], [69.5, 36], [67, 32.5], [65.5, 29], [62.5, 30], [59, 26.5], [57.5, 22.5], [59, 18],
    [60, 13.5]],
  // Japan and the Korean peninsula.
  [[84.8, 16.5], [87.2, 15.8], [88.4, 18.5], [86.6, 22.6], [85, 21.2]],
  // South-East Asian islands.
  [[77.5, 33], [83.5, 33.4], [85.5, 35.2], [81.5, 36.4], [77, 35.4]],
  // Australia.
  [[80, 40], [87.5, 38], [93.5, 40.5], [95, 46.5], [90.5, 51], [84, 50], [80.5, 46]],
];

/** Quadratic arc between two points, bulging to the north like a flight path. */
export function arcPath(from: Point, to: Point): string {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const lift = Math.min(12, Math.hypot(x2 - x1, y2 - y1) * 0.3);
  return `M${x1},${y1} Q${(x1 + x2) / 2},${(y1 + y2) / 2 - lift} ${x2},${y2}`;
}

/** Deterministic pseudo-random sequence for scattered scenery. */
export function scatter(seed: number, count: number): number[] {
  const values: number[] = [];
  let state = seed >>> 0;
  for (let index = 0; index < count; index++) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    values.push(state / 4_294_967_296);
  }
  return values;
}
