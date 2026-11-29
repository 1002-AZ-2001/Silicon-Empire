import { z } from 'zod';

export const WORKSHOP = {
  /** Whole land, bought parcel by parcel (see LAND). */
  columns: 128,
  rows: 128,
  tileSize: 32,
  initialCapitalCents: 2_500_000,
  demolitionRefundPercent: 50,
} as const;

/** Simulation clock. Speeds multiply the tick rate; 0 pauses the workshop. */
export const TIME = {
  ticksPerSecond: 20,
  speeds: [0, 1, 2, 5],
  /** Ticks run for one rendered frame at most; the rest is dropped after a long frame. */
  maxTicksPerFrame: 10,
} as const;

/**
 * Conveyor belts carry units along a tile split into `lengthUnits`.
 * Default values: 1 tile per second, 2 units per tile, 2 units per second.
 */
export const CONVEYOR = {
  lengthUnits: 20,
  speedUnitsPerTick: 1,
  spacingUnits: 10,
} as const;

/**
 * Routers move one unit at a time between conveyors, without inventory.
 * A splitter takes units from its back and hands them out in turn to its left, front and right.
 * A merger takes units in turn from its left, back and right and sends them to its front.
 */
export const ROUTER_TYPES = ['splitter', 'merger', 'smart-splitter'] as const;

/** Splitters hand units out to their left, front and right; the smart splitter follows a rule per output. */
export function isSplitter(type: MachineType): type is 'splitter' | 'smart-splitter' {
  return type === 'splitter' || type === 'smart-splitter';
}

/**
 * Rule of one output of a smart splitter (v0.29.0): listed items, any unit, the rest (units no output
 * lists), overflow (only when the matching outputs are full) or nothing.
 */
export const SMART_MODES = ['items', 'any', 'rest', 'overflow', 'none'] as const;
export type SmartMode = (typeof SMART_MODES)[number];
/** Items one output of a smart splitter can list. */
export const SMART_ITEMS_PER_OUTPUT = 4;
/** Longest conveyor line placed in one drag. */
export const MAX_LINE_LENGTH = 256;

/** Order of this list is the order of the construction bar. New types are appended to keep shortcuts stable. */
export const MACHINE_TYPES = [
  'storage', 'assembler', 'tester', 'receiving', 'conveyor', 'splitter', 'merger',
  'packager', 'warehouse', 'conveyor-fast', 'headquarters', 'shipping', 'lab', 'conveyor-express',
  'wall', 'door', 'sofa', 'coffee', 'desk', 'air-filter',
  'capacitor-press', 'pcb-etcher', 'coil-winder', 'smt-line',
  'grid-connection', 'generator', 'workstation', 'plant',
  'ram-fab', 'cpu-fab', 'gpu-fab',
  'tunnel-entrance', 'tunnel-exit', 'ramp-up', 'ramp-down',
  'solar-panel', 'battery', 'ups',
  'extractor', 'copper-mill', 'kiln', 'ferrite-furnace',
  'smart-splitter',
  'water-pump', 'oil-pump', 'pressurizer', 'well-extractor', 'fluid-tank',
  'biomass-burner', 'coal-generator', 'fuel-generator', 'geothermal', 'nuclear-plant', 'fusion-reactor',
  'smelter', 'alloy-furnace', 'press', 'assembly-station', 'fab-line', 'chem-plant', 'mixer', 'canner',
  'ion-implanter', 'quantum-fab', 'recycler',
] as const;
export type MachineType = (typeof MACHINE_TYPES)[number];

/** Conveyor generations and their speed in belt units per tick. */
export const CONVEYOR_SPEEDS = { conveyor: 1, 'conveyor-fast': 2, 'conveyor-express': 4 } as const;
export type ConveyorType = keyof typeof CONVEYOR_SPEEDS;

export function isConveyor(type: MachineType): type is ConveyorType {
  return type in CONVEYOR_SPEEDS;
}

/**
 * Tunnels carry units under anything: an entrance sends them to the first exit facing the same way
 * within `maxGap` tiles beyond it, at express speed. Another entrance facing that way stops the search.
 */
export const TUNNEL = { maxGap: 4, speed: CONVEYOR_SPEEDS['conveyor-express'] } as const;
export const TUNNEL_TYPES = ['tunnel-entrance', 'tunnel-exit'] as const;
export type TunnelType = (typeof TUNNEL_TYPES)[number];

export function isTunnel(type: MachineType): type is TunnelType {
  return (TUNNEL_TYPES as readonly MachineType[]).includes(type);
}

/**
 * Upper level: conveyors on pillars pass over belts, splitters, mergers, walls and doors, never over
 * other buildings. A ramp takes one tile on both levels: up from a belt behind it to the upper level, or
 * down from the upper level to what stands in front of it. Ramps run at express speed.
 */
export const ELEVATED = { costFactor: 2, rampSpeed: CONVEYOR_SPEEDS['conveyor-express'] } as const;
export const RAMP_TYPES = ['ramp-up', 'ramp-down'] as const;
export type RampType = (typeof RAMP_TYPES)[number];

export function isRamp(type: MachineType): type is RampType {
  return (RAMP_TYPES as readonly MachineType[]).includes(type);
}

/** Buildings that carry units on a belt: conveyors, tunnel ends and ramps. */
export function isBelt(type: MachineType): type is ConveyorType | TunnelType | RampType {
  return isConveyor(type) || isTunnel(type) || isRamp(type);
}

/** Ground buildings an upper conveyor may pass over. */
export function isLowBuilding(type: MachineType): boolean {
  return isBelt(type) || type === 'splitter' || type === 'smart-splitter' || type === 'merger' || type === 'wall' || type === 'door';
}

/** Buildings drawn as a line by dragging: conveyors and walls. */
export type LineType = ConveyorType | 'wall';

export function isLineType(type: MachineType): type is LineType {
  return isConveyor(type) || type === 'wall';
}

/** Walls and doors close rooms; furniture gives a room its purpose. None has an inventory or ports. */
export const ROOM_BOUNDARIES = ['wall', 'door'] as const;
export const FURNITURE = ['sofa', 'coffee', 'desk', 'air-filter', 'workstation', 'plant'] as const;
export type Furniture = (typeof FURNITURE)[number];

export function isRoomBoundary(type: MachineType): boolean {
  return (ROOM_BOUNDARIES as readonly MachineType[]).includes(type);
}

export function isFurniture(type: MachineType): type is Furniture {
  return (FURNITURE as readonly MachineType[]).includes(type);
}

/** Directions and port sides: 0 north, 1 east, 2 south, 3 west. */
export const DIRECTIONS = [0, 1, 2, 3] as const;
export type Direction = (typeof DIRECTIONS)[number];

const port = z.strictObject({
  kind: z.enum(['input', 'output', 'reject']),
  /** Side of the footprint when the machine faces north. */
  side: z.union(DIRECTIONS.map(direction => z.literal(direction))),
  /** Tile along that side, counted from the west for north and south, from the north for east and west. */
  offset: z.int().nonnegative(),
  /** Port added by an upgrade: present from this level on. */
  level: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
});

/** Display names are translated in the game interface (apps/web/src/i18n). */
const machineDefinition = z.strictObject({
  width: z.int().min(1).max(WORKSHOP.columns),
  height: z.int().min(1).max(WORKSHOP.rows),
  // Late power plants cost more than a starting capital (v0.31.0).
  costCents: z.int().nonnegative().max(WORKSHOP.initialCapitalCents * 20),
  /** Units held in the machine inventory. 0 means no inventory. */
  capacity: z.int().nonnegative(),
  ports: z.array(port.readonly()).readonly(),
}).refine(
  machine => machine.ports.every(({ side, offset }) => offset < (side % 2 === 0 ? machine.width : machine.height)),
  'Un port est placé hors de l’emprise.',
);

export type PortDefinition = z.infer<typeof port>;

export const MACHINES = z.record(z.enum(MACHINE_TYPES), machineDefinition.readonly()).readonly().parse({
  storage: {
    width: 1,
    height: 1,
    costCents: 60_000,
    capacity: 40,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'output', side: 0, offset: 0 },
    ],
  },
  assembler: {
    width: 2,
    height: 2,
    costCents: 180_000,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'input', side: 2, offset: 1 },
      { kind: 'output', side: 0, offset: 1 },
    ],
  },
  tester: {
    width: 2,
    height: 1,
    costCents: 240_000,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'output', side: 0, offset: 1 },
      { kind: 'reject', side: 1, offset: 0 },
    ],
  },
  receiving: {
    width: 3,
    height: 2,
    costCents: 420_000,
    capacity: 100,
    ports: [
      { kind: 'output', side: 0, offset: 1 },
      { kind: 'output', side: 0, offset: 0, level: 2 },
      { kind: 'output', side: 0, offset: 2, level: 3 },
      // Mk4 and Mk5: one output on each end.
      { kind: 'output', side: 1, offset: 0, level: 4 },
      { kind: 'output', side: 3, offset: 0, level: 5 },
    ],
  },
  conveyor: {
    width: 1,
    height: 1,
    costCents: 4_000,
    capacity: 0,
    ports: [],
  },
  splitter: {
    width: 1,
    height: 1,
    costCents: 15_000,
    capacity: 0,
    ports: [],
  },
  merger: {
    width: 1,
    height: 1,
    costCents: 15_000,
    capacity: 0,
    ports: [],
  },
  /** Smart splitter (v0.29.0): a rule per output, unlocked by research or the automation licence. */
  'smart-splitter': { width: 1, height: 1, costCents: 50_000, capacity: 0, ports: [] },
  /** Fluids (v0.31.0): pumps and well heads on their deposits, a pressurizer on a gas field, a tank. Pipes carry the fluids. */
  'water-pump': { width: 2, height: 2, costCents: 500_000, capacity: 0, ports: [] },
  'oil-pump': { width: 2, height: 2, costCents: 900_000, capacity: 0, ports: [] },
  pressurizer: { width: 2, height: 2, costCents: 1_500_000, capacity: 0, ports: [] },
  'well-extractor': { width: 2, height: 2, costCents: 400_000, capacity: 0, ports: [] },
  'fluid-tank': { width: 2, height: 2, costCents: 300_000, capacity: 400, ports: [] },
  /** Power plants (v0.31.0): solid fuels by conveyor, water and fuel by pipe; the nuclear plant sends out its waste. */
  'biomass-burner': { width: 2, height: 2, costCents: 150_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }] },
  'coal-generator': { width: 3, height: 2, costCents: 600_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }] },
  'fuel-generator': { width: 3, height: 2, costCents: 1_200_000, capacity: 0, ports: [] },
  geothermal: { width: 2, height: 2, costCents: 1_200_000, capacity: 0, ports: [] },
  'nuclear-plant': {
    width: 4, height: 4, costCents: 15_000_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'fusion-reactor': { width: 4, height: 4, costCents: 30_000_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }] },
  /** Recipe machines (v0.31.0): the recipe is chosen in the inspector; fluids come and go by pipe. */
  smelter: { width: 2, height: 2, costCents: 350_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'output', side: 0, offset: 1 }] },
  'alloy-furnace': {
    width: 3, height: 2, costCents: 700_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 }],
  },
  press: { width: 2, height: 2, costCents: 300_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'output', side: 0, offset: 1 }] },
  'assembly-station': {
    width: 3, height: 2, costCents: 800_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'fab-line': {
    width: 4, height: 3, costCents: 3_000_000, capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'input', side: 2, offset: 3 },
      { kind: 'output', side: 0, offset: 1 },
    ],
  },
  'chem-plant': { width: 3, height: 3, costCents: 1_800_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }] },
  mixer: { width: 2, height: 2, costCents: 900_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }] },
  canner: { width: 2, height: 2, costCents: 400_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'output', side: 0, offset: 1 }] },
  'ion-implanter': { width: 3, height: 3, costCents: 6_000_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }] },
  'quantum-fab': {
    width: 4, height: 4, costCents: 12_000_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 3 }, { kind: 'output', side: 0, offset: 1 }],
  },
  recycler: { width: 2, height: 2, costCents: 1_000_000, capacity: 0, ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'output', side: 0, offset: 1 }] },
  packager: {
    width: 2,
    height: 1,
    costCents: 300_000,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'input', side: 2, offset: 1 },
      { kind: 'output', side: 0, offset: 1 },
    ],
  },
  warehouse: {
    width: 2,
    height: 2,
    costCents: 250_000,
    capacity: 200,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'output', side: 0, offset: 1 },
    ],
  },
  'conveyor-fast': {
    width: 1,
    height: 1,
    costCents: 12_000,
    capacity: 0,
    ports: [],
  },
  /** Receives milestone deliveries. Only one per workshop; free to build. */
  headquarters: {
    width: 3,
    height: 2,
    costCents: 0,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'input', side: 2, offset: 2 },
    ],
  },
  shipping: {
    width: 2,
    height: 2,
    costCents: 160_000,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'input', side: 2, offset: 1, level: 2 },
      { kind: 'input', side: 3, offset: 0, level: 3 },
    ],
  },
  /** Receives the parts of the active research project. */
  lab: {
    width: 2,
    height: 2,
    costCents: 500_000,
    capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 },
      { kind: 'input', side: 2, offset: 1 },
    ],
  },
  'conveyor-express': {
    width: 1,
    height: 1,
    costCents: 30_000,
    capacity: 0,
    ports: [],
  },
  wall: { width: 1, height: 1, costCents: 2_000, capacity: 0, ports: [] },
  'tunnel-entrance': { width: 1, height: 1, costCents: 25_000, capacity: 0, ports: [] },
  'tunnel-exit': { width: 1, height: 1, costCents: 25_000, capacity: 0, ports: [] },
  'ramp-up': { width: 1, height: 1, costCents: 15_000, capacity: 0, ports: [] },
  'ramp-down': { width: 1, height: 1, costCents: 15_000, capacity: 0, ports: [] },
  door: { width: 1, height: 1, costCents: 15_000, capacity: 0, ports: [] },
  sofa: { width: 2, height: 1, costCents: 40_000, capacity: 0, ports: [] },
  coffee: { width: 1, height: 1, costCents: 60_000, capacity: 0, ports: [] },
  desk: { width: 2, height: 1, costCents: 80_000, capacity: 0, ports: [] },
  'air-filter': { width: 1, height: 1, costCents: 250_000, capacity: 0, ports: [] },
  'capacitor-press': {
    width: 2, height: 2, costCents: 600_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'pcb-etcher': {
    width: 2, height: 2, costCents: 800_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'coil-winder': {
    width: 2, height: 2, costCents: 900_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'smt-line': {
    width: 3, height: 2, costCents: 2_500_000, capacity: 0,
    ports: [
      { kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 },
    ],
  },
  'grid-connection': { width: 2, height: 1, costCents: 500_000, capacity: 0, ports: [] },
  generator: { width: 2, height: 2, costCents: 800_000, capacity: 0, ports: [] },
  /** Energy v0.25.0: solar panels, a battery bank and a UPS that only steps in during a grid cut. */
  'solar-panel': { width: 2, height: 2, costCents: 1_200_000, capacity: 0, ports: [] },
  battery: { width: 1, height: 2, costCents: 1_000_000, capacity: 0, ports: [] },
  ups: { width: 1, height: 1, costCents: 300_000, capacity: 0, ports: [] },
  /** Extraction v0.26.0: an extractor set on a deposit digs its ore; three refiners turn ores into raw materials. */
  extractor: { width: 2, height: 2, costCents: 600_000, capacity: 0, ports: [{ kind: 'output', side: 0, offset: 0 }] },
  'copper-mill': {
    width: 2, height: 2, costCents: 400_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  kiln: {
    width: 2, height: 2, costCents: 400_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'ferrite-furnace': {
    width: 2, height: 2, costCents: 450_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 1 }, { kind: 'output', side: 0, offset: 1 }],
  },
  /** Office computer: equips one office employee when it stands in an office. */
  workstation: { width: 1, height: 1, costCents: 150_000, capacity: 0, ports: [] },
  /** Semiconductor fabs: wafers and substrates in, chips out. */
  'ram-fab': {
    width: 3, height: 2, costCents: 1_500_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'cpu-fab': {
    width: 3, height: 3, costCents: 2_200_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 }],
  },
  'gpu-fab': {
    width: 3, height: 3, costCents: 2_500_000, capacity: 0,
    ports: [{ kind: 'input', side: 2, offset: 0 }, { kind: 'input', side: 2, offset: 2 }, { kind: 'output', side: 0, offset: 1 }],
  },
  /** Green plant: cheers up the staff when it stands in an office or a break room. */
  plant: { width: 1, height: 1, costCents: 8_000, capacity: 0, ports: [] },
} satisfies Record<MachineType, z.input<typeof machineDefinition>>);
