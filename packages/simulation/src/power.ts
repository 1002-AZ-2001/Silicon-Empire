import { CALENDAR, CLOCK, clockPowerPercent, ENERGY, LEVELS, PLOTS, PLOT_EFFECTS, POWER, POWER_PLANTS, POWER_SOURCES, POWER_USE_KW, STORAGE_UNITS, UTILITY_UPGRADES, WEAR } from '@silicon-empire/game-data';
import type { Recipe, SkillLevel } from '@silicon-empire/game-data';
import { tilesOf } from './rooms';
import { developerPercent } from './company';
import { batchTicks } from './staff';
import { isPlant, plantKw } from './plants';
import type { Machine, World } from './world';

export interface PowerNetwork {
  /** kW the sources deliver now: grid, generators and the sun. */
  readonly supplyKw: number;
  readonly demandKw: number;
  /** Share of the demand the sources and batteries cover, from 0 to 1; 0 while the breaker is open. */
  readonly ratio: number;
  /** kW drawn on grid connections, which the monthly bill charges. */
  readonly gridDemandKw: number;
  readonly generators: number;
  /** kW the solar panels give now. */
  readonly solarKw: number;
  /** kW the batteries and UPS give now, by storage id. */
  readonly dischargeKw: ReadonlyMap<number, number>;
  /** Batteries and UPS of the network, and what they hold and can hold in kWh. */
  readonly storages: readonly number[];
  readonly storedKwh: number;
  readonly capacityKwh: number;
}

/** Game hours in one tick: a game day of `ENERGY.dayTicks` lasts 24 hours. */
export const HOURS_PER_TICK = 24 / ENERGY.dayTicks;

/** Share of their peak the solar panels give at `tick`, in percent: sun in the middle of the day, seasons, average weather. */
export function solarPercent(tick: number): number {
  const phase = (tick % ENERGY.dayTicks) / ENERGY.dayTicks;
  if (phase < 0.25 || phase > 0.75) return 0;
  const sun = Math.sin(Math.PI * (phase - 0.25) / 0.5);
  // Months run from January at tick 0; June is the sunniest, December the darkest.
  const month = Math.floor(tick / CALENDAR.monthTicks) % 12;
  const season = ENERGY.winterPercent + (100 - ENERGY.winterPercent) * (1 + Math.cos(2 * Math.PI * (month - 5) / 12)) / 2;
  return Math.round(sun * season * ENERGY.weatherPercent / 100);
}

export interface PowerMap {
  readonly networks: readonly PowerNetwork[];
  /** Network index of each machine touching a cable, by machine id. */
  readonly machineNetwork: ReadonlyMap<number, number>;
}

/** kW a machine draws at its level and clock speed; 0 for machines without a motor. */
export function powerUse(machine: Machine): number {
  // Utility upgrades (storage, routers, laboratory…) change what a building does, not what it draws.
  const level = UTILITY_UPGRADES.includes(machine.type) ? 1 : machine.level ?? 1;
  // Over- and underclocking change power faster than speed.
  const clock = clockPowerPercent(machine.clock ?? CLOCK.base);
  return Math.ceil((POWER_USE_KW[machine.type] ?? 0) * LEVELS[level].powerPercent * clock / 10_000);
}

interface Topology {
  /** Network index of each machine touching a cable. */
  readonly machineNetwork: ReadonlyMap<number, number>;
  readonly networks: readonly {
    readonly fixed: number; readonly grid: number; readonly generators: number; readonly solarPeak: number; readonly demand: number;
    readonly storages: readonly number[];
    /** Power plants and geothermal plants, whose output changes from tick to tick (v0.31.0). */
    readonly plants: readonly number[];
  }[];
}

const topologies = new WeakMap<readonly Machine[], { cables: readonly number[]; cut: boolean; topology: Topology }>();
const balances = new WeakMap<Topology, { tick: number; energy: World['energy']; burners: World['burners']; map: PowerMap }>();

/**
 * Cables form networks of orthogonally adjacent tiles. A machine joins every network with a cable on
 * or next to its footprint, and joins those networks together. Grid connections deliver nothing while
 * the bill is unpaid. The sun sets what solar panels give; batteries cover what the sources lack (a UPS
 * only while the grid is cut); an open breaker leaves the whole layout without power.
 */
export function powerOf(world: Pick<World, 'machines' | 'cables' | 'columns' | 'rows' | 'utilities' | 'tick' | 'energy' | 'burners'>): PowerMap {
  const topology = topologyOf(world);
  const cached = balances.get(topology);
  if (cached && cached.tick === world.tick && cached.energy === world.energy && cached.burners === world.burners) return cached.map;
  const byId = new Map(world.machines.map(machine => [machine.id, machine]));
  const sun = solarPercent(world.tick);
  const tripped = world.energy.trippedUntil > world.tick;
  const networks = topology.networks.map(network => {
    const solarKw = Math.floor(network.solarPeak * sun / 100);
    // Burning plants add their output; a running fusion reactor then raises the whole supply.
    let plantKwTotal = 0;
    let boost = 0;
    for (const id of network.plants) {
      const machine = byId.get(id);
      if (!machine) continue;
      const kw = plantKw(world, machine);
      plantKwTotal += kw;
      if (kw > 0) boost = Math.max(boost, POWER_PLANTS[machine.type]?.gridBoostPercent ?? 0);
    }
    const supply = Math.floor((network.fixed + solarKw + plantKwTotal) * (100 + boost) / 100);
    let missing = Math.max(0, network.demand - supply);
    const dischargeKw = new Map<number, number>();
    let storedKwh = 0;
    let capacityKwh = 0;
    for (const id of network.storages) {
      const unit = storageOf(world, id);
      if (!unit) continue;
      const stored = (world.energy.charges[id] ?? 0) / 1000;
      storedKwh += stored;
      capacityKwh += unit.capacityKwh;
      if (missing <= 0 || (unit.cutOnly && !world.utilities.cut)) continue;
      const give = Math.min(missing, unit.powerKw, Math.floor(stored / HOURS_PER_TICK));
      if (give <= 0) continue;
      dischargeKw.set(id, give);
      missing -= give;
    }
    const delivered = network.demand - missing;
    // Free sources (generators, sun, batteries) run first; the grid covers the rest and bills it.
    const free = supply - network.grid + [...dischargeKw.values()].reduce((total, kw) => total + kw, 0);
    const gridDemandKw = Math.min(network.grid, Math.max(0, network.demand - free));
    return {
      supplyKw: supply, demandKw: network.demand, ratio: tripped ? 0 : Math.min(1, network.demand === 0 ? 1 : delivered / network.demand),
      gridDemandKw, generators: network.generators, solarKw, dischargeKw, storages: network.storages, storedKwh, capacityKwh,
    } satisfies PowerNetwork;
  });
  const map = { networks, machineNetwork: topology.machineNetwork };
  balances.set(topology, { tick: world.tick, energy: world.energy, burners: world.burners, map });
  return map;
}

function storageOf(world: Pick<World, 'machines'>, id: number) {
  const machine = world.machines.find(candidate => candidate.id === id);
  return machine ? STORAGE_UNITS[machine.type] : undefined;
}

function topologyOf(world: Pick<World, 'machines' | 'cables' | 'columns' | 'rows' | 'utilities'>): Topology {
  const cached = topologies.get(world.machines);
  if (cached && cached.cables === world.cables && cached.cut === world.utilities.cut) return cached.topology;
  const { columns, rows } = world;
  const parent = new Map<number, number>();
  const find = (tile: number): number => {
    let root = tile;
    while (parent.get(root) !== root) root = parent.get(root) as number;
    return root;
  };
  const join = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(Math.max(ra, rb), Math.min(ra, rb));
  };
  for (const tile of world.cables) parent.set(tile, tile);
  for (const tile of world.cables) {
    if (tile % columns < columns - 1 && parent.has(tile + 1)) join(tile, tile + 1);
    if (parent.has(tile + columns)) join(tile, tile + columns);
  }
  const touched = new Map<number, number>();
  for (const machine of world.machines) {
    if (!POWER_USE_KW[machine.type] && !POWER_SOURCES[machine.type] && !STORAGE_UNITS[machine.type] && !isPlant(machine)) continue;
    const cables = new Set<number>();
    for (const tile of tilesOf(machine, columns)) {
      const x = tile % columns;
      const y = Math.floor(tile / columns);
      for (const next of [tile, x > 0 ? tile - 1 : -1, x < columns - 1 ? tile + 1 : -1, y > 0 ? tile - columns : -1, y < rows - 1 ? tile + columns : -1]) {
        if (next >= 0 && parent.has(next)) cables.add(next);
      }
    }
    const [first, ...others] = [...cables];
    if (first === undefined) continue;
    for (const other of others) join(first, other);
    touched.set(machine.id, first);
  }
  const roots = new Map<number, number>();
  const totals: { fixed: number; demand: number; grid: number; generators: number; solarPeak: number; storages: number[]; plants: number[] }[] = [];
  const machineNetwork = new Map<number, number>();
  for (const machine of world.machines) {
    const cable = touched.get(machine.id);
    if (cable === undefined) continue;
    const root = find(cable);
    let index = roots.get(root);
    if (index === undefined) {
      index = totals.length;
      roots.set(root, index);
      totals.push({ fixed: 0, demand: 0, grid: 0, generators: 0, solarPeak: 0, storages: [], plants: [] });
    }
    machineNetwork.set(machine.id, index);
    const total = totals[index] as (typeof totals)[number];
    const source = POWER_SOURCES[machine.type];
    if (machine.type === 'solar-panel' && source) total.solarPeak += source.supplyKw;
    else if (source) {
      const delivered = source.billPerKwCents > 0 && world.utilities.cut ? 0 : source.supplyKw;
      total.fixed += delivered;
      if (source.billPerKwCents > 0) total.grid += delivered;
      else total.generators += 1;
    }
    if (STORAGE_UNITS[machine.type]) total.storages.push(machine.id);
    if (isPlant(machine)) total.plants.push(machine.id);
    total.demand += powerUse(machine);
  }
  const topology = { networks: totals, machineNetwork };
  topologies.set(world.machines, { cables: world.cables, cut: world.utilities.cut, topology });
  return topology;
}

/**
 * Energy of a layout after one tick: batteries give what `powerOf` drew from them and store the sources'
 * surplus (a UPS charges too); the breaker trips after `tripTicks` above the limit and closes after `resetTicks`.
 */
export function advanceEnergy(world: World): World['energy'] {
  if (!world.utilities.enabled) return world.energy;
  const { networks } = powerOf(world);
  const charges: Record<string, number> = { ...world.energy.charges };
  let overloaded = false;
  for (const network of networks) {
    let surplus = Math.max(0, network.supplyKw - network.demandKw);
    for (const id of network.storages) {
      const unit = storageOf(world, id);
      if (!unit) continue;
      const stored = charges[id] ?? 0;
      const given = network.dischargeKw.get(id) ?? 0;
      const taken = Math.min(surplus, unit.powerKw, Math.floor((unit.capacityKwh * 1000 - stored) / (HOURS_PER_TICK * 1000)));
      surplus -= Math.max(0, taken);
      const next = Math.min(unit.capacityKwh * 1000, Math.max(0, stored + Math.round((Math.max(0, taken) - given) * HOURS_PER_TICK * 1000)));
      if (next > 0) charges[id] = next;
      else delete charges[id];
    }
    const available = network.supplyKw + [...network.dischargeKw.values()].reduce((total, kw) => total + kw, 0);
    if (network.demandKw * 100 > available * ENERGY.breaker.overloadPercent) overloaded = true;
  }
  const tripped = world.energy.trippedUntil > world.tick;
  const overloadTicks = overloaded && !tripped ? world.energy.overloadTicks + 1 : 0;
  const trippedUntil = overloadTicks >= ENERGY.breaker.tripTicks ? world.tick + ENERGY.breaker.resetTicks : world.energy.trippedUntil;
  const energy = { charges, overloadTicks: overloadTicks >= ENERGY.breaker.tripTicks ? 0 : overloadTicks, trippedUntil };
  const same = energy.overloadTicks === world.energy.overloadTicks && energy.trippedUntil === world.energy.trippedUntil &&
    Object.keys(charges).length === Object.keys(world.energy.charges).length &&
    Object.entries(charges).every(([id, wh]) => world.energy.charges[id] === wh);
  return same ? world.energy : energy;
}

/** Share of its power a machine receives: 1 when utilities are off or it needs none. */
export function powerRatio(world: World, machine: Machine): number {
  if (!world.utilities.enabled || !POWER_USE_KW[machine.type]) return 1;
  const { networks, machineNetwork } = powerOf(world);
  const index = machineNetwork.get(machine.id);
  return index === undefined ? 0 : networks[index]?.ratio ?? 0;
}

export function wearOf(world: World, machine: Machine): number {
  return world.wear[machine.id] ?? 0;
}

export function brokenDown(world: World, machine: Machine): boolean {
  return world.utilities.enabled && wearOf(world, machine) >= WEAR.breakdown;
}

/**
 * Ticks the next batch of a machine takes: level and operator, then wear past `WEAR.slowFrom`,
 * then the share of power it receives. Null when it cannot start (no power or broken down).
 */
export function productionTicks(world: World, machine: Machine, recipe: Recipe, skill?: SkillLevel): number | null {
  const tested = batchTicks(recipe, machine, skill);
  // Developers shorten test benches with their test software.
  const base = machine.type === 'tester' ? Math.ceil(tested * developerPercent(world) / 100) : tested;
  if (!world.utilities.enabled) return base;
  const ratio = powerRatio(world, machine);
  if (ratio <= 0 || brokenDown(world, machine)) return null;
  const worn = wearOf(world, machine) >= WEAR.slowFrom ? Math.ceil(base * WEAR.slowPercent / 100) : base;
  return Math.ceil(worn / ratio);
}

/** Bill for the month: grid kW drawn and generator fuel. */
export function monthlyPowerBill(world: World): number {
  if (!world.utilities.enabled) return 0;
  // A plot by the river pays less for the grid.
  const river = !world.region && PLOTS[world.plot ?? 'workshop'].traits.includes('river') ? PLOT_EFFECTS.riverBillPercent : 100;
  return powerOf(world).networks.reduce((total, network) =>
    total + Math.ceil(network.gridDemandKw * (POWER_SOURCES['grid-connection']?.billPerKwCents ?? 0) * river / 100) +
      network.generators * (POWER_SOURCES.generator?.monthlyCents ?? 0), 0);
}

/** Monthly bill day: paid in full, or the grid is cut until the next bill is paid. */
/** Monthly bill: the home workshop's, plus `extraDue` for the sites abroad. */
export function advanceUtilities(
  world: World, tick: number, capitalCents: number, extraDue = 0,
): { utilities: World['utilities']; capitalCents: number } {
  const { utilities } = world;
  if (!utilities.enabled || tick < utilities.nextBill) return { utilities, capitalCents };
  // The bill is computed as if the grid were connected, so that paying it lifts the cut.
  const due = monthlyPowerBill({ ...world, utilities: { ...utilities, cut: false } }) + extraDue;
  const nextBill = utilities.nextBill + POWER.billPeriodTicks;
  if (capitalCents >= due) {
    return { utilities: { ...utilities, cut: false, nextBill, spentCents: utilities.spentCents + due }, capitalCents: capitalCents - due };
  }
  return { utilities: { ...utilities, cut: true, nextBill }, capitalCents };
}
