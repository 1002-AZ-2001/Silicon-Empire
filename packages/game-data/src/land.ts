import type { MilestoneId } from './progression';
import type { DepositKind, Purity } from './production';

/**
 * The land is cut into square parcels, numbered row by row (parcel = row × gridColumns + column).
 * A new workshop owns the four parcels in the north-west corner, the 64 × 64 workshop of earlier
 * versions; neighbouring parcels are bought one at a time, each costing more than the last.
 */
export const LAND = {
  parcelSize: 32,
  gridColumns: 4,
  gridRows: 4,
  initialParcels: [0, 1, 4, 5],
  firstPriceCents: 1_000_000,
  priceStepCents: 500_000,
  /** In progression, buying land opens with this milestone. Sandbox workshops can always buy. */
  requiredFrom: 'warehouse' as MilestoneId,
} as const;

/**
 * Plots of the town a new company chooses from before building, as in a life simulation. Every plot
 * sits on the same 4 × 4 parcel grid; it decides which parcels are owned at the start, its price and its
 * traits. A highway shortens slow deliveries, a river lowers the grid bill, and deposits can be dug.
 * The old workshop plot is the land of earlier versions: four parcels, no trait, no deposit.
 */
export const PLOT_IDS = ['workshop', 'north', 'quay', 'quarry', 'park'] as const;
export type PlotId = (typeof PLOT_IDS)[number];
export const PLOT_TRAITS = ['highway', 'river', 'deposits'] as const;
export type PlotTrait = (typeof PLOT_TRAITS)[number];

/** A deposit covers 2 × 2 tiles from its anchor; the building that works it is set exactly on it. */
export interface Deposit {
  readonly ore: DepositKind;
  readonly purity: Purity;
  readonly x: number;
  readonly y: number;
}

export interface Plot {
  readonly parcels: readonly number[];
  readonly priceCents: number;
  readonly traits: readonly PlotTrait[];
  readonly deposits: readonly Deposit[];
  /** Place on the town map, in map units (0–100). */
  readonly map: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

export const PLOTS: Readonly<Record<PlotId, Plot>> = {
  workshop: { parcels: [0, 1, 4, 5], priceCents: 1_000_000, traits: [], deposits: [], map: { x: 8, y: 10, width: 22, height: 22 } },
  north: {
    parcels: [0, 1, 2, 4, 5, 6], priceCents: 1_500_000, traits: ['highway', 'deposits'],
    deposits: [
      { ore: 'coal', purity: 'normal', x: 80, y: 10 },
      { ore: 'oil', purity: 'normal', x: 86, y: 40 },
    ],
    map: { x: 40, y: 6, width: 34, height: 22 },
  },
  quay: {
    parcels: [0, 1, 4, 5, 8, 9], priceCents: 1_500_000, traits: ['river', 'deposits'],
    // Springs along the river bank.
    deposits: [
      { ore: 'water', purity: 'rich', x: 2, y: 20 },
      { ore: 'water', purity: 'normal', x: 2, y: 60 },
      { ore: 'water', purity: 'normal', x: 2, y: 84 },
    ],
    map: { x: 8, y: 44, width: 22, height: 34 },
  },
  quarry: {
    parcels: [0, 1, 4, 5], priceCents: 1_400_000, traits: ['deposits'],
    deposits: [
      { ore: 'quartz-sand', purity: 'rich', x: 6, y: 6 },
      { ore: 'copper-ore', purity: 'normal', x: 50, y: 10 },
      { ore: 'iron-ore', purity: 'normal', x: 12, y: 52 },
      { ore: 'coal', purity: 'rich', x: 40, y: 44 },
      // A gas field and its three wells.
      { ore: 'gas-field', purity: 'normal', x: 24, y: 30 },
      { ore: 'gas-well', purity: 'normal', x: 19, y: 29 },
      { ore: 'gas-well', purity: 'rich', x: 29, y: 29 },
      { ore: 'gas-well', purity: 'poor', x: 24, y: 35 },
    ],
    map: { x: 40, y: 40, width: 22, height: 22 },
  },
  park: {
    parcels: [0, 1, 2, 4, 5, 6, 8, 9, 10], priceCents: 2_000_000, traits: ['highway', 'deposits'],
    deposits: [
      { ore: 'copper-ore', purity: 'poor', x: 70, y: 8 },
      { ore: 'quartz-sand', purity: 'poor', x: 8, y: 70 },
      { ore: 'geyser', purity: 'normal', x: 50, y: 50 },
      { ore: 'oil', purity: 'rich', x: 88, y: 70 },
      { ore: 'water', purity: 'normal', x: 40, y: 88 },
    ],
    map: { x: 68, y: 40, width: 28, height: 40 },
  },
};

/** Capital a new company can spend on its plot on top of its usual start: the old workshop leaves it unchanged. */
export const PLOT_BUDGET_CENTS = 1_000_000;
/** A career starts without capital: the town grants enough for the dearest plot. */
export const CAREER_PLOT_GRANT_CENTS = 2_000_000;

export function plotBudget(career: boolean): number {
  return career ? CAREER_PLOT_GRANT_CENTS : PLOT_BUDGET_CENTS;
}

/** Effects of the plot traits. */
export const PLOT_EFFECTS = { highwayLeadPercent: 75, riverBillPercent: 75 } as const;
