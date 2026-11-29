import { z } from 'zod';

export const ITEM_CATEGORIES = [
  'cpu', 'gpu', 'ram', 'storage', 'motherboard', 'power-supply', 'case', 'packaging', 'product', 'raw', 'component', 'fluid',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const CUSTOM_ITEMS = ['pc-custom', 'pc-custom-tested', 'pc-custom-packaged'] as const;

/** Order of this list is the stable order used when a machine releases mixed stock. */
export const ITEM_TYPES = [
  'cpu-8c', 'gpu-8g', 'ram-16g', 'ssd-1t', 'motherboard-atx', 'psu-650', 'case-standard', 'carton',
  'ram-32g', 'ssd-2t', 'psu-450',
  'pc-office', 'pc-office-tested', 'pc-office-packaged',
  'pc-gaming', 'pc-gaming-tested', 'pc-gaming-packaged',
  'pc-professional', 'pc-professional-tested', 'pc-professional-packaged', 'pc-professional-rejected',
  ...CUSTOM_ITEMS,
  'ceramic-powder', 'copper-foil', 'fiberglass-sheet', 'ferrite-core',
  'capacitor-reel', 'bare-pcb', 'transformer', 'circuit-board',
  // Historical parts of the career eras (eras.ts), appended so that the release order above is kept.
  'cpu-8bit', 'cpu-16bit', 'cpu-32bit', 'cpu-233m', 'cpu-64bit',
  'ram-4k', 'ram-640k', 'ram-1m', 'ram-32m', 'ram-1g',
  'floppy-8in', 'hdd-10m', 'hdd-40m', 'hdd-4g', 'hdd-250g',
  'board-s100', 'board-isa8', 'board-isa16', 'board-agp', 'board-pcie',
  'psu-linear', 'psu-at', 'case-desk', 'case-tower', 'gpu-3d', 'gpu-256m',
  // Semiconductors made in a career workshop.
  'silicon-wafer', 'chip-substrate', 'chip-ram', 'chip-cpu', 'chip-gpu',
  // Ores dug out of the deposits of a plot (v0.26.0).
  'copper-ore', 'quartz-sand', 'iron-ore',
  // v0.31.0: coal, and fluids that only travel through pipes.
  'coal', 'water', 'crude-oil', 'fuel', 'nitrogen',
  'wood-pellets', 'fuel-rod', 'nuclear-waste', 'fusion-core',
  // Materials and parts of the recipe machines (v0.31.0).
  'copper-ingot', 'iron-ingot', 'raw-silicon', 'steel', 'copper-wire', 'steel-sheet', 'plastic-pellets', 'plastic-housing',
  'solder-paste', 'empty-canister', 'water-canister', 'fuel-canister', 'doped-wafer', 'quantum-chip', 'server-module',
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/**
 * Purchases are delivered to a receiving dock in lots of `lotSize` identical units. A shop order may
 * hold up to `maxLots` lots per line; a line of many lots of one component earns a volume discount,
 * the largest threshold reached applying. Discounts are listed from the largest threshold down.
 */
export const PURCHASE = {
  lotSize: 10,
  maxLots: 20,
  volumeDiscounts: [{ lots: 10, percent: 10 }, { lots: 5, percent: 5 }],
} as const;

/** Display names are translated in the game interface (apps/web/src/i18n). */
const itemDefinition = z.strictObject({
  category: z.enum(ITEM_CATEGORIES),
  /** Fictional manufacturer, or the workshop for its own products. */
  manufacturer: z.string().min(1),
  /** Supplier price; null for products made in the workshop, which cannot be bought. */
  unitCostCents: z.int().positive().nullable(),
});

export const ITEMS = z.record(z.enum(ITEM_TYPES), itemDefinition.readonly()).readonly().parse({
  'cpu-8c': {
    category: 'cpu',
    manufacturer: 'Arkelis',
    unitCostCents: 18_000,
  },
  'gpu-8g': {
    category: 'gpu',
    manufacturer: 'Voltrane',
    unitCostCents: 23_000,
  },
  'ram-16g': {
    category: 'ram',
    manufacturer: 'Mnemora',
    unitCostCents: 4_000,
  },
  'ssd-1t': {
    category: 'storage',
    manufacturer: 'Stratavault',
    unitCostCents: 5_500,
  },
  'motherboard-atx': {
    category: 'motherboard',
    manufacturer: 'Ferrolux',
    unitCostCents: 9_500,
  },
  'psu-650': {
    category: 'power-supply',
    manufacturer: 'Kelvane',
    unitCostCents: 5_500,
  },
  'psu-450': {
    category: 'power-supply',
    manufacturer: 'Kelvane',
    unitCostCents: 4_000,
  },
  'case-standard': {
    category: 'case',
    manufacturer: 'Carrène',
    unitCostCents: 4_500,
  },
  carton: {
    category: 'packaging',
    manufacturer: 'Embalis',
    unitCostCents: 300,
  },
  'ram-32g': {
    category: 'ram',
    manufacturer: 'Mnemora',
    unitCostCents: 9_500,
  },
  'ssd-2t': {
    category: 'storage',
    manufacturer: 'Stratavault',
    unitCostCents: 10_000,
  },
  'pc-office': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-office-tested': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-office-packaged': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-gaming': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-gaming-tested': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-gaming-packaged': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-professional': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-professional-tested': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-professional-packaged': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-professional-rejected': {
    category: 'product',
    manufacturer: 'Silicon Empire',
    unitCostCents: null,
  },
  'pc-custom': {
    category: 'product', manufacturer: 'Silicon Empire', unitCostCents: null,
  },
  'pc-custom-tested': {
    category: 'product', manufacturer: 'Silicon Empire', unitCostCents: null,
  },
  'pc-custom-packaged': {
    category: 'product', manufacturer: 'Silicon Empire', unitCostCents: null,
  },
  // Career raw materials, sold by the bag, spool or sheet.
  'ceramic-powder': { category: 'raw', manufacturer: 'Minéraux Arvel', unitCostCents: 2_500 },
  'copper-foil': { category: 'raw', manufacturer: 'Cuprion', unitCostCents: 2_000 },
  'fiberglass-sheet': { category: 'raw', manufacturer: 'Verrane', unitCostCents: 4_000 },
  'ferrite-core': { category: 'raw', manufacturer: 'Magnetis', unitCostCents: 3_000 },
  // Career components: made in the workshop, or bought at a premium once board assembly is licensed.
  'capacitor-reel': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 18_200 },
  'bare-pcb': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 23_400 },
  transformer: { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 31_200 },
  'circuit-board': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: null },
  // Historical parts: an office PC of every era costs about as much as a modern one (see GAME_BALANCE.md).
  'cpu-8bit': { category: 'cpu', manufacturer: 'Arkelis', unitCostCents: 9_000 },
  'cpu-16bit': { category: 'cpu', manufacturer: 'Arkelis', unitCostCents: 11_000 },
  'cpu-32bit': { category: 'cpu', manufacturer: 'Arkelis', unitCostCents: 15_000 },
  'cpu-233m': { category: 'cpu', manufacturer: 'Arkelis', unitCostCents: 16_000 },
  'cpu-64bit': { category: 'cpu', manufacturer: 'Arkelis', unitCostCents: 17_000 },
  'ram-4k': { category: 'ram', manufacturer: 'Mnemora', unitCostCents: 13_000 },
  'ram-640k': { category: 'ram', manufacturer: 'Mnemora', unitCostCents: 11_000 },
  'ram-1m': { category: 'ram', manufacturer: 'Mnemora', unitCostCents: 8_000 },
  'ram-32m': { category: 'ram', manufacturer: 'Mnemora', unitCostCents: 6_000 },
  'ram-1g': { category: 'ram', manufacturer: 'Mnemora', unitCostCents: 4_500 },
  'floppy-8in': { category: 'storage', manufacturer: 'Stratavault', unitCostCents: 11_000 },
  'hdd-10m': { category: 'storage', manufacturer: 'Stratavault', unitCostCents: 11_500 },
  'hdd-40m': { category: 'storage', manufacturer: 'Stratavault', unitCostCents: 9_500 },
  'hdd-4g': { category: 'storage', manufacturer: 'Stratavault', unitCostCents: 7_000 },
  'hdd-250g': { category: 'storage', manufacturer: 'Stratavault', unitCostCents: 6_000 },
  'board-s100': { category: 'motherboard', manufacturer: 'Ferrolux', unitCostCents: 6_000 },
  'board-isa8': { category: 'motherboard', manufacturer: 'Ferrolux', unitCostCents: 5_500 },
  'board-isa16': { category: 'motherboard', manufacturer: 'Ferrolux', unitCostCents: 6_500 },
  'board-agp': { category: 'motherboard', manufacturer: 'Ferrolux', unitCostCents: 9_500 },
  'board-pcie': { category: 'motherboard', manufacturer: 'Ferrolux', unitCostCents: 10_500 },
  'psu-linear': { category: 'power-supply', manufacturer: 'Kelvane', unitCostCents: 3_500 },
  'psu-at': { category: 'power-supply', manufacturer: 'Kelvane', unitCostCents: 3_500 },
  'case-desk': { category: 'case', manufacturer: 'Carrène', unitCostCents: 4_500 },
  'case-tower': { category: 'case', manufacturer: 'Carrène', unitCostCents: 4_500 },
  'gpu-3d': { category: 'gpu', manufacturer: 'Voltrane', unitCostCents: 22_000 },
  'gpu-256m': { category: 'gpu', manufacturer: 'Voltrane', unitCostCents: 22_000 },
  // Semiconductors: raw wafers and substrates, then chips made in the workshop or bought at a premium.
  'silicon-wafer': { category: 'raw', manufacturer: 'Silexa', unitCostCents: 4_000 },
  'chip-substrate': { category: 'raw', manufacturer: 'Silexa', unitCostCents: 1_500 },
  'chip-ram': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 7_500 },
  'chip-cpu': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 20_000 },
  'chip-gpu': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: 26_000 },
  'copper-ore': { category: 'raw', manufacturer: 'Gisement', unitCostCents: 600 },
  'quartz-sand': { category: 'raw', manufacturer: 'Gisement', unitCostCents: 500 },
  'iron-ore': { category: 'raw', manufacturer: 'Gisement', unitCostCents: 700 },
  coal: { category: 'raw', manufacturer: 'Gisement', unitCostCents: 400 },
  // One unit of a fluid is a cubic metre; fluids are never sold loose.
  water: { category: 'fluid', manufacturer: 'Gisement', unitCostCents: null },
  'crude-oil': { category: 'fluid', manufacturer: 'Gisement', unitCostCents: null },
  fuel: { category: 'fluid', manufacturer: 'Silicon Empire', unitCostCents: null },
  nitrogen: { category: 'fluid', manufacturer: 'Gisement', unitCostCents: null },
  // Fuels of the power plants, and what the nuclear plant leaves behind.
  'wood-pellets': { category: 'raw', manufacturer: 'Sylvane', unitCostCents: 300 },
  'fuel-rod': { category: 'raw', manufacturer: 'Atomeris', unitCostCents: 400_000 },
  'nuclear-waste': { category: 'raw', manufacturer: 'Silicon Empire', unitCostCents: null },
  'fusion-core': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: null },
  'copper-ingot': { category: 'raw', manufacturer: 'Cuprion', unitCostCents: 1_500 },
  'iron-ingot': { category: 'raw', manufacturer: 'Ferrolux', unitCostCents: 1_200 },
  'raw-silicon': { category: 'raw', manufacturer: 'Silexa', unitCostCents: 2_000 },
  steel: { category: 'raw', manufacturer: 'Ferrolux', unitCostCents: 3_000 },
  'copper-wire': { category: 'raw', manufacturer: 'Cuprion', unitCostCents: 800 },
  'steel-sheet': { category: 'raw', manufacturer: 'Ferrolux', unitCostCents: 4_000 },
  'plastic-pellets': { category: 'raw', manufacturer: 'Polyma', unitCostCents: 1_000 },
  'plastic-housing': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: null },
  'solder-paste': { category: 'raw', manufacturer: 'Polyma', unitCostCents: 2_500 },
  'empty-canister': { category: 'packaging', manufacturer: 'Polyma', unitCostCents: 100 },
  'water-canister': { category: 'packaging', manufacturer: 'Polyma', unitCostCents: 300 },
  'fuel-canister': { category: 'packaging', manufacturer: 'Polyma', unitCostCents: 2_000 },
  'doped-wafer': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: null },
  'quantum-chip': { category: 'component', manufacturer: 'Silicon Empire', unitCostCents: null },
  'server-module': { category: 'product', manufacturer: 'Silicon Empire', unitCostCents: null },
} satisfies Record<ItemType, z.input<typeof itemDefinition>>);
