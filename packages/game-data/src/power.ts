import { TIME } from './construction';
import type { MachineType } from './construction';

/**
 * Electricity and wear, for workshops created from v0.11.0 on. Machines draw power from the network
 * of cables they touch; sources feed that network. Production machines wear out with each batch.
 */
export const POWER_USE_KW: Readonly<Partial<Record<MachineType, number>>> = {
  assembler: 10, tester: 8, packager: 6, lab: 20,
  'capacitor-press': 12, 'pcb-etcher': 15, 'coil-winder': 15, 'smt-line': 30,
  'ram-fab': 35, 'cpu-fab': 50, 'gpu-fab': 55,
  extractor: 20, 'copper-mill': 10, kiln: 14, 'ferrite-furnace': 16,
};

export interface PowerSource {
  readonly supplyKw: number;
  /** Monthly cost per kW drawn by the machines of its network (grid), or flat (fuel). */
  readonly billPerKwCents: number;
  readonly monthlyCents: number;
}

export const POWER_SOURCES: Readonly<Partial<Record<MachineType, PowerSource>>> = {
  'grid-connection': { supplyKw: 150, billPerKwCents: 1_200, monthlyCents: 0 },
  generator: { supplyKw: 60, billPerKwCents: 0, monthlyCents: 40_000 },
  // Peak output; the sun sets how much of it arrives (ENERGY).
  'solar-panel': { supplyKw: 40, billPerKwCents: 0, monthlyCents: 0 },
};

/** Energy storage: what it holds and how fast it gives it back. A UPS only discharges while the grid is cut. */
export const STORAGE_UNITS: Readonly<Partial<Record<MachineType, { readonly capacityKwh: number; readonly powerKw: number; readonly cutOnly: boolean }>>> = {
  battery: { capacityKwh: 400, powerKw: 80, cutOnly: false },
  ups: { capacityKwh: 60, powerKw: 60, cutOnly: true },
};

/**
 * Day, seasons and breaker. A game day lasts `dayTicks` (30 days a game month): the sun shines in its
 * middle half, strongest at noon. Summer gives the full peak, winter `winterPercent` of it, and weather
 * keeps `weatherPercent` on average. A network drawing more than `overloadPercent` of what it can supply
 * for `tripTicks` in a row trips: everything on it stops for `resetTicks`.
 */
export const ENERGY = {
  dayTicks: TIME.ticksPerSecond * 10,
  winterPercent: 25,
  weatherPercent: 55,
  breaker: { overloadPercent: 120, tripTicks: TIME.ticksPerSecond * 3, resetTicks: TIME.ticksPerSecond * 10 },
} as const;

export const POWER = {
  /** Price of one tile of cable. Cables lie under buildings and conveyors. */
  cableCostCents: 500,
  /** Bills are paid once a month, like salaries. */
  billPeriodTicks: TIME.ticksPerSecond * 300,
} as const;

export const UPGRADE_LEVELS = [2, 3] as const;
export type UpgradeLevel = (typeof UPGRADE_LEVELS)[number];
export type MachineLevel = 1 | UpgradeLevel;

/** Speed, power draw and wear by machine level. */
export const LEVELS: Readonly<Record<MachineLevel, { readonly speed: number; readonly powerPercent: number; readonly wearPerBatch: number }>> = {
  1: { speed: 1, powerPercent: 100, wearPerBatch: 2 },
  2: { speed: 2, powerPercent: 150, wearPerBatch: 2 },
  3: { speed: 3, powerPercent: 200, wearPerBatch: 1 },
};

/** Upgrade price to Mk2 and to Mk3 for each production machine and for the docks. */
export const UPGRADE_COSTS: Readonly<Partial<Record<MachineType, Readonly<Record<UpgradeLevel, number>>>>> = {
  assembler: { 2: 300_000, 3: 600_000 },
  tester: { 2: 350_000, 3: 700_000 },
  packager: { 2: 400_000, 3: 800_000 },
  'capacitor-press': { 2: 400_000, 3: 800_000 },
  'pcb-etcher': { 2: 500_000, 3: 1_000_000 },
  'coil-winder': { 2: 550_000, 3: 1_100_000 },
  'smt-line': { 2: 1_200_000, 3: 2_400_000 },
  'ram-fab': { 2: 800_000, 3: 1_600_000 },
  'cpu-fab': { 2: 1_500_000, 3: 3_000_000 },
  'gpu-fab': { 2: 1_800_000, 3: 3_600_000 },
  extractor: { 2: 600_000, 3: 1_200_000 },
  'copper-mill': { 2: 400_000, 3: 800_000 },
  kiln: { 2: 400_000, 3: 800_000 },
  'ferrite-furnace': { 2: 450_000, 3: 900_000 },
  // Docks, storage, routers and the lab: half their price for Mk2, their price for Mk3.
  receiving: { 2: 210_000, 3: 420_000 },
  shipping: { 2: 80_000, 3: 160_000 },
  storage: { 2: 30_000, 3: 60_000 },
  warehouse: { 2: 125_000, 3: 250_000 },
  splitter: { 2: 7_500, 3: 15_000 },
  merger: { 2: 7_500, 3: 15_000 },
  lab: { 2: 250_000, 3: 500_000 },
  // The headquarters is free to build: its upgrades have their own price.
  headquarters: { 2: 500_000, 3: 1_000_000 },
};

/** Receiving and shipping docks: an upgrade adds a port (see MACHINES) and multiplies what they hold. */
export const DOCK_TYPES = ['receiving', 'shipping'] as const;
export const DOCK_CAPACITY_FACTOR: Readonly<Record<MachineLevel, number>> = { 1: 1, 2: 2, 3: 4 };

export function isDock(type: MachineType): type is (typeof DOCK_TYPES)[number] {
  return (DOCK_TYPES as readonly MachineType[]).includes(type);
}

/** Buildings whose upgrade multiplies what they hold by `DOCK_CAPACITY_FACTOR`. */
export const CAPACITY_UPGRADES: readonly MachineType[] = [...DOCK_TYPES, 'storage', 'warehouse'];

/** Buildings upgraded for what they do, not for speed: no batches, so no wear and no power change. */
export const UTILITY_UPGRADES: readonly MachineType[] = [...CAPACITY_UPGRADES, 'splitter', 'merger', 'lab', 'headquarters'];

/**
 * Effects of the utility upgrades: filters of a splitter (one per level), research analysis speed of the
 * laboratory in percent, milestone rewards and career wholesale prices raised by the headquarters.
 */
export const UTILITY_LEVELS: Readonly<Record<MachineLevel, {
  readonly filters: number;
  readonly analysisPercent: number;
  readonly rewardPercent: number;
  readonly wholesalePercent: number;
}>> = {
  1: { filters: 1, analysisPercent: 100, rewardPercent: 0, wholesalePercent: 0 },
  2: { filters: 2, analysisPercent: 150, rewardPercent: 10, wholesalePercent: 2 },
  3: { filters: 3, analysisPercent: 200, rewardPercent: 20, wholesalePercent: 4 },
};

export const WEAR = {
  /** A machine stops at this wear until it is repaired. */
  breakdown: 200,
  /** From this wear on, batches take `slowPercent` of their time. */
  slowFrom: 140,
  slowPercent: 125,
  /** Repair price in percent of what the machine cost, upgrades included. */
  repairPercent: 10,
} as const;
