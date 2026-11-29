import { ITEMS } from '@silicon-empire/game-data';

/**
 * Catalogue and balance of the PC brand tycoon (prototype). Every value a playtest may want to tune
 * lives here: part prices and traits, audiences, market and launch rules. Prices are in cents.
 */

export const AUDIENCES = ['office', 'gaming'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const SLOTS = ['cpu', 'gpu', 'cooling'] as const;
export type Slot = (typeof SLOTS)[number];

export interface Part {
  readonly slot: Slot;
  readonly costCents: number;
  /** Points of performance the part brings; the PC's score is their sum. */
  readonly performance: number;
  /** Heat to evacuate, in watts. */
  readonly heatW: number;
  /** Cooling only: watts it evacuates quietly, and its noise at rest in decibels. */
  readonly capacityW?: number;
  readonly baseNoiseDb?: number;
}

/** Parts on sale. The mid processor and graphics card are the factory catalogue's own, at its prices. */
export const PARTS = {
  'cpu-a4': { slot: 'cpu', costCents: 9_000, performance: 25, heatW: 35 },
  'cpu-r8': { slot: 'cpu', costCents: ITEMS['cpu-8c'].unitCostCents ?? 18_000, performance: 45, heatW: 65 },
  'cpu-x12': { slot: 'cpu', costCents: 33_000, performance: 60, heatW: 105 },
  'gpu-integrated': { slot: 'gpu', costCents: 0, performance: 5, heatW: 0 },
  'gpu-g8': { slot: 'gpu', costCents: ITEMS['gpu-8g'].unitCostCents ?? 23_000, performance: 30, heatW: 120 },
  'gpu-g16': { slot: 'gpu', costCents: 52_000, performance: 45, heatW: 220 },
  'cooler-stock': { slot: 'cooling', costCents: 1_500, performance: 0, heatW: 0, capacityW: 140, baseNoiseDb: 30 },
  'cooler-tower': { slot: 'cooling', costCents: 5_500, performance: 0, heatW: 0, capacityW: 260, baseNoiseDb: 26 },
  'cooler-liquid': { slot: 'cooling', costCents: 12_000, performance: 0, heatW: 0, capacityW: 360, baseNoiseDb: 24 },
} as const satisfies Readonly<Record<string, Part>>;

export type PartId = keyof typeof PARTS;

export function partsFor(slot: Slot): PartId[] {
  return (Object.keys(PARTS) as PartId[]).filter(id => PARTS[id].slot === slot);
}

/**
 * Parts every PC has whatever its options, from the factory catalogue (memory, storage, motherboard,
 * power supply, case), plus assembly.
 */
export const BASE_COST_CENTS = (['ram-16g', 'ssd-1t', 'motherboard-atx', 'psu-650', 'case-standard'] as const)
  .reduce((total, item) => total + (ITEMS[item].unitCostCents ?? 0), 0) + 3_000;

export interface AudienceRules {
  /** Buyers a day for a PC that fully satisfies them at the reference price. */
  readonly buyersPerDay: number;
  readonly referencePriceCents: number;
  /** How strongly demand falls when the price rises above the reference (and rises below it). */
  readonly priceElasticity: number;
  /** Performance score at which buyers are satisfied. */
  readonly performanceTarget: number;
  /** Noise at which buyers start to complain, and the decibels over it at which they reject the PC. */
  readonly comfortDb: number;
  readonly toleranceDb: number;
  /** Weights of performance and silence in the PC's appeal; they add up to 1. */
  readonly performanceWeight: number;
  readonly silenceWeight: number;
}

export const AUDIENCE_RULES: Readonly<Record<Audience, AudienceRules>> = {
  office: {
    buyersPerDay: 12, referencePriceCents: 70_000, priceElasticity: 2,
    performanceTarget: 35, comfortDb: 28, toleranceDb: 15, performanceWeight: 0.35, silenceWeight: 0.65,
  },
  gaming: {
    buyersPerDay: 6, referencePriceCents: 140_000, priceElasticity: 1.5,
    performanceTarget: 80, comfortDb: 32, toleranceDb: 25, performanceWeight: 0.7, silenceWeight: 0.3,
  },
};

export const BALANCE = {
  startCashCents: 15_000_000,
  /** Design, tests and announcement of each launch, paid once with the series. */
  launchCostCents: 500_000,
  saleDays: 30,
  /** Interest fades a little every day after the launch. */
  dailyDecay: 0.97,
  /** Appeal counts squared: a PC half as good sells a quarter as much. */
  appealExponent: 2,
  /** A performance score above the target still helps, up to this share of it. */
  performanceCap: 1.2,
  /** Fans speed up above this share of the cooler's capacity, adding this many decibels per 100 %. */
  quietLoad: 0.5,
  noisePerLoad: 20,
  /** Unsold units go to a reseller at this share of their cost at the end of the sale. */
  clearancePercent: 30,
  minBatch: 10,
  maxBatch: 2_000,
  minPriceCents: 10_000,
  maxPriceCents: 1_000_000,
  maxNameLength: 40,
} as const;
