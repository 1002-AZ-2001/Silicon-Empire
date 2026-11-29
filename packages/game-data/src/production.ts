import { designParts } from './design';
import { eraAssembly } from './eras';
import { ITEMS } from './items';
import type { EraId } from './eras';
import type { PublishedDesign } from './design';
import type { MachineType } from './construction';
import type { ItemType } from './items';

export const STANDARD_MODELS = ['office', 'gaming', 'professional'] as const;
export type StandardModel = (typeof STANDARD_MODELS)[number];
export const PRODUCT_MODELS = [...STANDARD_MODELS, 'custom'] as const;
export type ProductModel = (typeof PRODUCT_MODELS)[number];

export interface Recipe {
  /** Units consumed at once when a batch starts. */
  readonly inputs: Readonly<Partial<Record<ItemType, number>>>;
  readonly output: ItemType;
  /** Every nth batch is rejected across all machines running this recipe. */
  readonly rejection?: { readonly item: ItemType; readonly every: number };
  /** Duration of one batch at 20 ticks per second. */
  readonly ticks: number;
}

/**
 * Office is the default model for each production machine.
 * Inputs are consumed atomically when a batch starts and recorded as work in progress;
 * a finished unit waits in the machine while its output buffer is full.
 */
export const RECIPES = {
  assembler: {
    inputs: {
      'cpu-8c': 1, 'ram-16g': 1, 'ssd-1t': 1, 'motherboard-atx': 1, 'psu-650': 1, 'case-standard': 1,
    },
    output: 'pc-office',
    ticks: 600,
  },
  tester: {
    inputs: { 'pc-office': 1 },
    output: 'pc-office-tested',
    ticks: 200,
  },
  packager: {
    inputs: { 'pc-office-tested': 1, carton: 1 },
    output: 'pc-office-packaged',
    ticks: 160,
  },
} as const satisfies Partial<Record<MachineType, Recipe>>;

export type ProductionMachine = keyof typeof RECIPES;

export const GAMING_RECIPES = {
  assembler: {
    inputs: { ...RECIPES.assembler.inputs, 'gpu-8g': 1 },
    output: 'pc-gaming',
    ticks: 900,
  },
  tester: {
    inputs: { 'pc-gaming': 1 },
    output: 'pc-gaming-tested',
    ticks: 300,
  },
  packager: {
    inputs: { 'pc-gaming-tested': 1, carton: 1 },
    output: 'pc-gaming-packaged',
    ticks: 160,
  },
} as const satisfies Record<ProductionMachine, Recipe>;

export const PROFESSIONAL_RECIPES = {
  assembler: {
    inputs: {
      'cpu-8c': 1, 'gpu-8g': 1, 'ram-32g': 1, 'ssd-2t': 1, 'motherboard-atx': 1, 'psu-650': 1, 'case-standard': 1,
    },
    output: 'pc-professional',
    ticks: 1200,
  },
  tester: {
    inputs: { 'pc-professional': 1 },
    output: 'pc-professional-tested',
    rejection: { item: 'pc-professional-rejected', every: 8 },
    ticks: 400,
  },
  packager: {
    inputs: { 'pc-professional-tested': 1, carton: 1 },
    output: 'pc-professional-packaged',
    ticks: 160,
  },
} as const satisfies Record<ProductionMachine, Recipe>;

const recipes: Record<StandardModel, Partial<Record<MachineType, Recipe>>> = {
  office: RECIPES,
  gaming: GAMING_RECIPES,
  professional: PROFESSIONAL_RECIPES,
};

/** Career component machines: one recipe each, whatever the PC model setting. */
export const COMPONENT_RECIPES = {
  'capacitor-press': { inputs: { 'ceramic-powder': 2, 'copper-foil': 1 }, output: 'capacitor-reel', ticks: 240 },
  'pcb-etcher': { inputs: { 'fiberglass-sheet': 1, 'copper-foil': 2 }, output: 'bare-pcb', ticks: 300 },
  'coil-winder': { inputs: { 'copper-foil': 2, 'ferrite-core': 2 }, output: 'transformer', ticks: 400 },
  'smt-line': { inputs: { 'bare-pcb': 1, 'capacitor-reel': 2, transformer: 1 }, output: 'circuit-board', ticks: 600 },
  'ram-fab': { inputs: { 'silicon-wafer': 1, 'chip-substrate': 1 }, output: 'chip-ram', ticks: 300 },
  'cpu-fab': { inputs: { 'silicon-wafer': 2, 'chip-substrate': 1 }, output: 'chip-cpu', ticks: 600 },
  'gpu-fab': { inputs: { 'silicon-wafer': 2, 'chip-substrate': 2 }, output: 'chip-gpu', ticks: 600 },
  // Refiners: two units of ore make one unit of raw material.
  'copper-mill': { inputs: { 'copper-ore': 2 }, output: 'copper-foil', ticks: 120 },
  kiln: { inputs: { 'quartz-sand': 2 }, output: 'ceramic-powder', ticks: 120 },
  'ferrite-furnace': { inputs: { 'iron-ore': 2 }, output: 'ferrite-core', ticks: 160 },
} as const satisfies Partial<Record<MachineType, Recipe>>;

/** Ores and how fast an extractor digs them: one unit every `ticks` on a normal deposit, scaled by purity in percent. */
export const ORES = ['copper-ore', 'quartz-sand', 'iron-ore', 'coal'] as const;
export type OreType = (typeof ORES)[number];
export const PURITIES = ['poor', 'normal', 'rich'] as const;
export type Purity = (typeof PURITIES)[number];
export const EXTRACTION = {
  ticks: 60,
  purityPercent: { poor: 50, normal: 100, rich: 200 } as Readonly<Record<Purity, number>>,
} as const;

/** Fluids (v0.31.0): items that move through pipes, never on conveyors. */
export const FLUIDS = ['water', 'crude-oil', 'fuel', 'nitrogen'] as const;
export type FluidType = (typeof FLUIDS)[number];

export function isFluid(item: ItemType): item is FluidType {
  return (FLUIDS as readonly ItemType[]).includes(item);
}

/** What a deposit holds: an ore for extractors, or a spring, oil, a gas field, a gas well or a geyser. */
export const DEPOSIT_KINDS = [...ORES, 'water', 'oil', 'gas-field', 'gas-well', 'geyser'] as const;
export type DepositKind = (typeof DEPOSIT_KINDS)[number];

/** Buildings set exactly on a deposit, and the deposits each one takes. */
export const DEPOSIT_MACHINES: Readonly<Partial<Record<MachineType, readonly DepositKind[]>>> = {
  extractor: ORES,
  'water-pump': ['water'],
  'oil-pump': ['oil'],
  pressurizer: ['gas-field'],
  'well-extractor': ['gas-well'],
  geothermal: ['geyser'],
};

/** Pumps and well heads: the fluid they draw, one unit every `ticks` on a normal deposit. */
export const FLUID_EXTRACTION = {
  'water-pump': { output: 'water', ticks: 30 },
  'oil-pump': { output: 'crude-oil', ticks: 60 },
  'well-extractor': { output: 'nitrogen', ticks: 40 },
} as const satisfies Partial<Record<MachineType, { output: FluidType; ticks: number }>>;

/**
 * Pipes (v0.31.0): laid like cables, under buildings; a building standing on a pipe tile is on its
 * network. A network moves at most `unitsPerSecond` units of each fluid every second. A tank stores
 * fluids only; a well head draws gas only within `pressurizerRange` tiles of a running pressurizer.
 */
export const PIPES = { costCents: 1_000, unitsPerSecond: 10, pressurizerRange: 16 } as const;

export function isOre(item: ItemType): item is OreType {
  return (ORES as readonly ItemType[]).includes(item);
}
export type ComponentMachine = keyof typeof COMPONENT_RECIPES;
export const COMPONENT_MACHINES = Object.keys(COMPONENT_RECIPES) as ComponentMachine[];

/**
 * One alternative recipe per component machine and refiner, unlocked by analysing prototypes at the
 * laboratory. Each trades one input, the speed or the quantities against the standard recipe.
 */
export const ALTERNATE_RECIPES = {
  // Lean ceramic: one ceramic powder less, one copper foil more, slower (open from the start since v0.27.0).
  'capacitor-press': { inputs: { 'ceramic-powder': 1, 'copper-foil': 2 }, output: 'capacitor-reel', ticks: 300 },
  // Thick laminate: one copper foil less, one fiberglass sheet more, faster (open from the start since v0.27.0).
  'pcb-etcher': { inputs: { 'fiberglass-sheet': 2, 'copper-foil': 1 }, output: 'bare-pcb', ticks: 240 },
  // Iron-core winding: raw iron ore instead of ferrite cores.
  'coil-winder': { inputs: { 'copper-foil': 3, 'iron-ore': 2 }, output: 'transformer', ticks: 480 },
  // Dense layout: more capacitors replace the transformer.
  'smt-line': { inputs: { 'bare-pcb': 1, 'capacitor-reel': 4 }, output: 'circuit-board', ticks: 720 },
  // Bare-die memory: a second wafer replaces the substrate.
  'ram-fab': { inputs: { 'silicon-wafer': 2 }, output: 'chip-ram', ticks: 420 },
  // Fast processor run: one more wafer, a fifth faster.
  'cpu-fab': { inputs: { 'silicon-wafer': 3, 'chip-substrate': 1 }, output: 'chip-cpu', ticks: 480 },
  // Copper interposer: one substrate less, copper foil instead, slower.
  'gpu-fab': { inputs: { 'silicon-wafer': 2, 'chip-substrate': 1, 'copper-foil': 2 }, output: 'chip-gpu', ticks: 720 },
  // Fast refining: twice the speed for half as much ore again per unit.
  'copper-mill': { inputs: { 'copper-ore': 3 }, output: 'copper-foil', ticks: 60 },
  // Iron-fluxed firing: half the sand, one iron ore, slower.
  kiln: { inputs: { 'quartz-sand': 1, 'iron-ore': 1 }, output: 'ceramic-powder', ticks: 160 },
  'ferrite-furnace': { inputs: { 'iron-ore': 3 }, output: 'ferrite-core', ticks: 80 },
} as const satisfies Record<ComponentMachine, Recipe>;

/** Alternatives every company has from the start; prototypes unlock the others. */
export const FREE_ALTERNATES = ['capacitor-press', 'pcb-etcher'] as const satisfies readonly ComponentMachine[];

/**
 * Recipe machines (v0.31.0): each offers several recipes, chosen per machine; the first is the default.
 * Fluids in a recipe arrive and leave by pipe. Names, quantities and times are Silicon Empire's own.
 */
export const RECIPE_MACHINES = {
  smelter: {
    'copper-ingot': { inputs: { 'copper-ore': 1 }, output: 'copper-ingot', ticks: 80 },
    'iron-ingot': { inputs: { 'iron-ore': 1 }, output: 'iron-ingot', ticks: 80 },
    'raw-silicon': { inputs: { 'quartz-sand': 2 }, output: 'raw-silicon', ticks: 120 },
  },
  'alloy-furnace': {
    steel: { inputs: { 'iron-ingot': 2, coal: 1 }, output: 'steel', ticks: 160 },
  },
  press: {
    'copper-wire': { inputs: { 'copper-ingot': 1 }, output: 'copper-wire', ticks: 60 },
    'copper-foil': { inputs: { 'copper-ingot': 1 }, output: 'copper-foil', ticks: 60 },
    'steel-sheet': { inputs: { steel: 1 }, output: 'steel-sheet', ticks: 100 },
    'plastic-housing': { inputs: { 'plastic-pellets': 2 }, output: 'plastic-housing', ticks: 120 },
  },
  'assembly-station': {
    'case-standard': { inputs: { 'steel-sheet': 2, 'plastic-housing': 1 }, output: 'case-standard', ticks: 300 },
    'psu-650': { inputs: { 'copper-wire': 3, transformer: 1 }, output: 'psu-650', ticks: 400 },
  },
  'fab-line': {
    'server-module': { inputs: { 'circuit-board': 1, 'chip-cpu': 2, 'steel-sheet': 2, 'solder-paste': 1 }, output: 'server-module', ticks: 900 },
    'fusion-core': { inputs: { 'quantum-chip': 2, 'steel-sheet': 4, 'doped-wafer': 2, 'copper-wire': 8 }, output: 'fusion-core', ticks: 2_400 },
  },
  'chem-plant': {
    'plastic-pellets': { inputs: { 'crude-oil': 3 }, output: 'plastic-pellets', ticks: 120 },
    fuel: { inputs: { 'crude-oil': 2 }, output: 'fuel', ticks: 80 },
    'silicon-wafer': { inputs: { 'raw-silicon': 2, nitrogen: 1 }, output: 'silicon-wafer', ticks: 200 },
  },
  mixer: {
    'solder-paste': { inputs: { 'copper-ingot': 1, 'plastic-pellets': 1, water: 2 }, output: 'solder-paste', ticks: 160 },
  },
  canner: {
    'water-canister': { inputs: { 'empty-canister': 1, water: 1 }, output: 'water-canister', ticks: 40 },
    'fuel-canister': { inputs: { 'empty-canister': 1, fuel: 1 }, output: 'fuel-canister', ticks: 40 },
    water: { inputs: { 'water-canister': 1 }, output: 'water', ticks: 40 },
    fuel: { inputs: { 'fuel-canister': 1 }, output: 'fuel', ticks: 40 },
  },
  'ion-implanter': {
    'doped-wafer': { inputs: { 'silicon-wafer': 1, nitrogen: 2 }, output: 'doped-wafer', ticks: 300 },
  },
  'quantum-fab': {
    'quantum-chip': { inputs: { 'doped-wafer': 2, 'chip-cpu': 1, nitrogen: 4 }, output: 'quantum-chip', ticks: 1_200 },
  },
  recycler: {
    'copper-ingot': { inputs: { 'pc-professional-rejected': 1 }, output: 'copper-ingot', ticks: 200 },
    'fuel-rod': { inputs: { 'nuclear-waste': 3 }, output: 'fuel-rod', ticks: 2_400 },
  },
} as const satisfies Partial<Record<MachineType, Readonly<Record<string, Recipe>>>>;

export type RecipeMachine = keyof typeof RECIPE_MACHINES;

export function isRecipeMachine(type: MachineType): type is RecipeMachine {
  return type in RECIPE_MACHINES;
}

/** Recipes a recipe machine offers, by key; the first one is its default. */
export function recipesOf(type: RecipeMachine): Readonly<Record<string, Recipe>> {
  return RECIPE_MACHINES[type];
}

/** Refiners: their alternatives are the only ones to unlock outside a career. */
export const REFINERS = ['copper-mill', 'kiln', 'ferrite-furnace'] as const satisfies readonly ComponentMachine[];

/**
 * Clock speed of production machines and extractors, in percent. Each cadence module raises the
 * ceiling by `modulePoints`; power grows faster than speed (see `clockPowerPercent`).
 */
export const CLOCK = {
  min: 10,
  base: 100,
  modulePoints: 50,
  maxModules: 3,
  moduleCents: 300_000,
} as const;

/** Machines with a clock: production lines, component machines, refiners and extractors. */
export function isClockable(type: MachineType): boolean {
  return type === 'extractor' || type in RECIPES || isComponentMachine(type) || isRecipeMachine(type) || type in FLUID_EXTRACTION;
}

/** Quick settings offered beside the slider; above 100 % they need cadence modules. */
export const CLOCK_PRESETS = [50, 75, 100, 125, 150] as const;

export function maxClock(modules: number): number {
  return CLOCK.base + CLOCK.modulePoints * modules;
}

/**
 * Power drawn at a clock speed, in percent of the nominal power: (clock / 100) ^ 1.5, rounded.
 * Written with a square root so the result is the same on every engine.
 */
export function clockPowerPercent(clock: number): number {
  return Math.round(clock * Math.sqrt(clock) / 10);
}

export function isComponentMachine(type: MachineType): type is ComponentMachine {
  return type in COMPONENT_RECIPES;
}

/** Parts a career company can replace by its own chips in the PCs it assembles. */
export const HOUSE_CHIPS = ['cpu', 'gpu', 'ram'] as const;
export type HouseChip = (typeof HOUSE_CHIPS)[number];
export const HOUSE_CHIP_ITEMS: Readonly<Record<HouseChip, ItemType>> = { cpu: 'chip-cpu', gpu: 'chip-gpu', ram: 'chip-ram' };

/** Assembly inputs with the bought processor, graphics card or memory replaced by the company's chip. */
export function withHouseChips(
  inputs: Readonly<Partial<Record<ItemType, number>>>, chips: readonly HouseChip[],
): Readonly<Partial<Record<ItemType, number>>> {
  if (chips.length === 0) return inputs;
  const result: Partial<Record<ItemType, number>> = {};
  for (const [item, count] of Object.entries(inputs) as [ItemType, number][]) {
    const { category } = ITEMS[item];
    const chip = (HOUSE_CHIPS as readonly string[]).includes(category) && chips.includes(category as HouseChip)
      ? HOUSE_CHIP_ITEMS[category as HouseChip] : item;
    result[chip] = (result[chip] ?? 0) + count;
  }
  return result;
}

/**
 * Recipe of a machine for a PC model. In a historical career era, the assembler takes the parts of the
 * era and the models it cannot build have no recipe; testers and packagers are the same in every era.
 */
export function recipeOf(
  type: MachineType, model: ProductModel = 'office', design?: PublishedDesign | null, era: EraId = 'modern',
  chips: readonly HouseChip[] = [], ore?: OreType, alternate = false, recipeId?: string,
): Recipe | undefined {
  // A recipe machine runs its chosen recipe, or its first one.
  if (isRecipeMachine(type)) {
    const recipes: Readonly<Record<string, Recipe>> = RECIPE_MACHINES[type];
    return recipeId === undefined ? Object.values(recipes)[0] : recipes[recipeId];
  }
  // An extractor digs the ore of the deposit it stands on, without inputs.
  if (type === 'extractor') return ore ? { inputs: {}, output: ore, ticks: EXTRACTION.ticks } : undefined;
  if (type in FLUID_EXTRACTION) {
    const { output, ticks } = FLUID_EXTRACTION[type as keyof typeof FLUID_EXTRACTION];
    return { inputs: {}, output, ticks };
  }
  if (alternate) return isComponentMachine(type) ? ALTERNATE_RECIPES[type] : undefined;
  const recipe = baseRecipe(type, model, design, era);
  return recipe && type === 'assembler' && chips.length > 0 ? { ...recipe, inputs: withHouseChips(recipe.inputs, chips) } : recipe;
}

function baseRecipe(type: MachineType, model: ProductModel, design: PublishedDesign | null | undefined, era: EraId): Recipe | undefined {
  if (isComponentMachine(type)) return COMPONENT_RECIPES[type];
  if (model !== 'custom' && era !== 'modern') {
    const inputs = eraAssembly(era, model);
    const recipe = recipes[model]?.[type];
    if (!inputs || !recipe) return undefined;
    return type === 'assembler' ? { ...recipe, inputs } : recipe;
  }
  if (model !== 'custom') return recipes[model]?.[type];
  if (era !== 'modern') return undefined;
  if (!design) return undefined;
  if (type === 'assembler') return { inputs: designParts(design.spec), output: 'pc-custom', ticks: 900 };
  if (type === 'tester') return { inputs: { 'pc-custom': 1 }, output: 'pc-custom-tested', ticks: 240 };
  if (type === 'packager') return { inputs: { 'pc-custom-tested': 1, carton: 1 }, output: 'pc-custom-packaged', ticks: 160 };
  return undefined;
}

/** Batches are timed in ticks at 20 ticks per second; rates are shown per minute. */
export const TICKS_PER_MINUTE = 1_200;

/** Units per minute of `count` units every `ticks` ticks. */
export function perMinute(count: number, ticks: number): number {
  return count * TICKS_PER_MINUTE / ticks;
}

export const PRODUCTION = {
  /**
   * Buffers by machine level (v0.29.0): each input holds this many batches of its ingredient, and each
   * output (the reject port too) this many finished units.
   */
  buffer: { 1: 4, 2: 6, 3: 8, 4: 8, 5: 8 },
} as const satisfies { buffer: Record<1 | 2 | 3 | 4 | 5, number> };

/** Share of the catalogue price paid back for bought units taken out of a machine and sold back (v0.29.0). */
export const BUYBACK_PERCENT = 80;

/** Batches of each ingredient an input buffer holds at a machine level. */
export function inputBatches(level: 1 | 2 | 3 | 4 | 5 = 1): number {
  return PRODUCTION.buffer[level];
}

/** Finished units each output buffer holds at a machine level. */
export function outputCapacity(level: 1 | 2 | 3 | 4 | 5 = 1): number {
  return PRODUCTION.buffer[level];
}
