import { CALENDAR } from './eras';
import type { ItemType } from './items';

/**
 * Contracts board (v0.31.0): each month the board offers a few orders for items the company can make.
 * An accepted order is filled by a shipping dock assigned to it and paid in full when the last unit
 * arrives, or at `latePercent` once its due date has passed. Missions are a fixed chain of larger orders
 * without due date. Prices are per unit and include the premium of a firm order.
 */
export interface ContractItem {
  readonly unitCents: number;
  readonly minUnits: number;
  readonly maxUnits: number;
}

export const CONTRACT_ITEMS: Readonly<Partial<Record<ItemType, ContractItem>>> = {
  'pc-office-packaged': { unitCents: 95_000, minUnits: 5, maxUnits: 20 },
  'pc-gaming-packaged': { unitCents: 150_000, minUnits: 4, maxUnits: 15 },
  'pc-professional-packaged': { unitCents: 240_000, minUnits: 3, maxUnits: 10 },
  'capacitor-reel': { unitCents: 16_000, minUnits: 20, maxUnits: 80 },
  'bare-pcb': { unitCents: 21_000, minUnits: 20, maxUnits: 60 },
  transformer: { unitCents: 28_000, minUnits: 15, maxUnits: 50 },
  'circuit-board': { unitCents: 100_000, minUnits: 5, maxUnits: 20 },
  'chip-ram': { unitCents: 7_000, minUnits: 30, maxUnits: 120 },
  'chip-cpu': { unitCents: 18_500, minUnits: 20, maxUnits: 80 },
  'chip-gpu': { unitCents: 24_000, minUnits: 20, maxUnits: 60 },
  'copper-foil': { unitCents: 2_400, minUnits: 40, maxUnits: 150 },
  'ceramic-powder': { unitCents: 3_000, minUnits: 40, maxUnits: 150 },
  'ferrite-core': { unitCents: 3_600, minUnits: 40, maxUnits: 150 },
  // v0.31.0: products of the metallurgy, chemistry and frontier branches.
  steel: { unitCents: 3_600, minUnits: 40, maxUnits: 150 },
  'copper-wire': { unitCents: 1_000, minUnits: 60, maxUnits: 200 },
  'steel-sheet': { unitCents: 4_800, minUnits: 30, maxUnits: 120 },
  'plastic-housing': { unitCents: 2_600, minUnits: 30, maxUnits: 120 },
  'fuel-canister': { unitCents: 2_400, minUnits: 30, maxUnits: 100 },
  'doped-wafer': { unitCents: 9_000, minUnits: 20, maxUnits: 80 },
  'quantum-chip': { unitCents: 60_000, minUnits: 5, maxUnits: 20 },
  'server-module': { unitCents: 220_000, minUnits: 3, maxUnits: 10 },
};

export const CONTRACTS = {
  /** Offers on the board at a time, renewed every month. */
  offers: 3,
  /** Accepted contracts running at the same time. */
  maxActive: 3,
  refreshTicks: CALENDAR.monthTicks,
  /** Due date: one to three months after acceptance. */
  minMonths: 1,
  maxMonths: 3,
  /** Price premium over the unit price, in percent: from `minPremium` to `maxPremium`. */
  minPremium: 110,
  maxPremium: 150,
  /** Share of the reward paid when the last unit arrives after the due date. */
  latePercent: 50,
  /** Share of the reward paid as a penalty to abandon an accepted contract. */
  abandonPercent: 20,
} as const;

/** A step of the missions chain: deliver `units` of `item`, earn `rewardCents`. */
export interface Mission {
  readonly item: ItemType;
  readonly units: number;
  readonly rewardCents: number;
}

/** Missions of a career (components first) and of the other modes (PCs). */
export const MISSIONS: Readonly<Record<'career' | 'classic', readonly Mission[]>> = {
  career: [
    { item: 'capacitor-reel', units: 30, rewardCents: 600_000 },
    { item: 'bare-pcb', units: 30, rewardCents: 800_000 },
    { item: 'transformer', units: 30, rewardCents: 1_000_000 },
    { item: 'circuit-board', units: 20, rewardCents: 2_500_000 },
    { item: 'pc-office-packaged', units: 20, rewardCents: 2_500_000 },
    { item: 'chip-cpu', units: 50, rewardCents: 1_500_000 },
    { item: 'pc-gaming-packaged', units: 20, rewardCents: 4_000_000 },
    { item: 'pc-professional-packaged', units: 15, rewardCents: 5_000_000 },
  ],
  classic: [
    { item: 'pc-office-packaged', units: 10, rewardCents: 400_000 },
    { item: 'pc-office-packaged', units: 25, rewardCents: 1_000_000 },
    { item: 'pc-gaming-packaged', units: 15, rewardCents: 1_500_000 },
    { item: 'pc-professional-packaged', units: 10, rewardCents: 2_000_000 },
    { item: 'pc-professional-packaged', units: 30, rewardCents: 5_000_000 },
  ],
};

/** Highest reward an offer for `units` of `item` can carry. */
export function maxContractReward(item: ItemType, units: number): number {
  const entry = CONTRACT_ITEMS[item];
  return entry ? Math.ceil(entry.unitCents * units * CONTRACTS.maxPremium / 10_000) * 100 : 0;
}
