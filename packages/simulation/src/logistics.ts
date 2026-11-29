import {
  CONVEYOR, CONVEYOR_SPEEDS, ITEM_TYPES, MACHINES, MILESTONES, PURCHASE, outputCapacity, REGIONS, TRANSFER, TUNNEL, ELEVATED, MARKETING, UTILITY_LEVELS, FLUIDS, PIPES, PLANT_BUFFERS, POWER_PLANTS, TIME, isBelt, isConveyor, isFluid, isRamp, isSplitter, marketOfModel, recipeOf,
} from '@silicon-empire/game-data';
import type { Direction, EraId, MachineLevel, ItemType, PortDefinition, Recipe, SubsidiaryProduct } from '@silicon-empire/game-data';
import { addItems, inputRoom, inventoryTotal, mergeInventories, mostStocked } from './inventory';
import type { Inventory } from './inventory';
import { chipsOf, eraOf, machineRecipe, milestoneDone, stillNeeded } from './progress';
import type { Progress } from './progress';
import { LEVELS, ROLE_EFFECTS, WEAR } from '@silicon-empire/game-data';
import { pipeNetworks, pressurized } from './fluids';
import { fuelRoom } from './plants';
import { contractTakes, deliverToContract, refreshContracts } from './contracts';
import { finishAnalysis, holdCapacity, projectTicks, researchPartsDone, researchStillNeeded } from './research';
import type { ResearchState } from './research';
import { acceptsSale } from './sales';
import { advanceAbroad, marketOfProduct } from './abroad';
import type { DockAccess } from './abroad';
import { advanceCareer, erasBehind, localWholesalePrice, marketPercent, marketPrice, sellLocally, sellToMarket, wholesalePrice } from './career';
import { clampReputation, recordSale } from './competition';
import { managerMorale, researchBoost, restockItem, salesBonusPercent, technicianRepairs } from './company';
import { advanceStaff, assignBaseOperators, operatorOf, staffRequired } from './staff';
import { advanceEnergy, advanceUtilities, brokenDown, monthlyPowerBill, powerRatio, productionTicks } from './power';
import { regionalMaterialPercent, regionalPayroll, siteView, withSite } from './sites';
import { placeOf, transferCost, transferTicks } from './transfers';
import { plantMorale, poolSizeOf, rejectionFor, staffRested } from './rooms';
import { MERGER_INPUTS, ROUTER_SIDES, dockSpace, footprintOf, layersOf, orderCost, scarceItems } from './world';
import type { BeltItem, Ledger, Machine, Placement, ProductionState, RouterState, SmartRule, Tile, World } from './world';

const STEPS: readonly Tile[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

export function opposite(direction: Direction): Direction {
  return ((direction + 2) % 4) as Direction;
}

export function neighbour(tile: Tile, direction: Direction): Tile {
  const step = STEPS[direction] ?? { x: 0, y: 0 };
  return { x: tile.x + step.x, y: tile.y + step.y };
}

export interface WorldPort {
  readonly kind: PortDefinition['kind'];
  /** Footprint tile holding the port. */
  readonly tile: Tile;
  /** Direction the port faces, outward from the machine. */
  readonly side: Direction;
}

/** Ports of a placed machine, rotated with it. Rotation turns the footprint clockwise around its centre. */
export function portsOf(placement: Placement & Pick<Machine, 'model' | 'level'>): WorldPort[] {
  const definition = MACHINES[placement.type];
  const rejects = recipeOf(placement.type, placement.model)?.rejection;
  const level = placement.level ?? 1;
  return definition.ports.filter(port => (port.kind !== 'reject' || rejects) && (port.level ?? 1) <= level).map(port => {
    let width: number = definition.width;
    let height: number = definition.height;
    let x = port.side === 1 ? width - 1 : port.side === 3 ? 0 : port.offset;
    let y = port.side === 2 ? height - 1 : port.side === 0 ? 0 : port.offset;
    for (let turn = 0; turn < placement.rotation; turn++) {
      [x, y] = [height - 1 - y, x];
      [width, height] = [height, width];
    }
    return {
      kind: port.kind,
      tile: { x: placement.x + x, y: placement.y + y },
      side: ((port.side + placement.rotation) % 4) as Direction,
    };
  });
}

export type BeltTarget =
  | { readonly kind: 'belt'; readonly id: number }
  | { readonly kind: 'stock'; readonly id: number }
  | { readonly kind: 'router'; readonly id: number };

/** Directions of the left, front and right sides of a router facing `rotation`. */
export function routerSides(rotation: Direction): readonly [Direction, Direction, Direction] {
  return [((rotation + 3) % 4) as Direction, rotation, ((rotation + 1) % 4) as Direction];
}

interface RouterLinks {
  readonly id: number;
  readonly type: 'splitter' | 'merger' | 'smart-splitter';
  /** Splitter: left, front, right. Merger: front only. Stock and belt targets only. */
  readonly outputs: readonly (BeltTarget | null)[];
  /** Feeding conveyor ids. Splitter: back only. Merger: left, back, right. */
  readonly inputs: readonly (number | null)[];
  /** Same sides: whether a conveyor or a machine port set against the router feeds it. */
  readonly fed: readonly boolean[];
}

interface Links {
  /** Every conveyor in ascending id order with its speed and the place its front unit goes to. */
  readonly conveyors: readonly { readonly id: number; readonly speed: number; readonly target: BeltTarget | null }[];
  /** Connected output ports in ascending machine id, then catalogue port order: onto a belt or straight into a router. */
  readonly outputs: readonly {
    readonly id: number; readonly belt?: number; readonly router?: number; readonly product?: ItemType;
    /** Receiving docks: the item this port is reserved to, or the items reserved to its other ports. */
    readonly filter?: ItemType; readonly reserved?: readonly ItemType[];
  }[];
  /** Splitters and mergers in ascending id order. */
  readonly routers: readonly RouterLinks[];
  /** Production machines in ascending id order with their recipe. */
  readonly producers: readonly { readonly id: number; readonly recipe: Recipe }[];
  /** Directions in which units arrive on each conveyor, by conveyor id. */
  readonly feeds: ReadonlyMap<number, readonly Direction[]>;
  readonly speeds: ReadonlyMap<number, number>;
}

type Layout = Pick<World, 'machines' | 'columns' | 'rows' | 'design' | 'progress'>;
const linkCache = new WeakMap<readonly Machine[], { design: World['design']; era: EraId; chips: string; links: Links }>();

function isRouter(machine: Machine | undefined): machine is Machine & { type: 'splitter' | 'merger' | 'smart-splitter' } {
  return machine?.type === 'splitter' || machine?.type === 'merger' || machine?.type === 'smart-splitter';
}

/** Where a unit leaving `from` towards `direction` goes, given the building on the next tile. */
/**
 * What a unit leaving towards `direction` enters on tile `next`. Belts enter buildings through their input
 * ports; a splitter or merger set against a building that takes units feeds it through any edge (`anyEdge`).
 */
function receiverOf(next: Tile, receiver: Machine | undefined, direction: Direction, anyEdge = false): BeltTarget | null {
  if (!receiver) return null;
  // Units reach a tunnel exit only through its tunnel, and the foot of a ramp down only from above.
  if (receiver.type === 'tunnel-exit' || receiver.type === 'ramp-down') return null;
  if (isConveyor(receiver.type) || receiver.type === 'tunnel-entrance' || receiver.type === 'ramp-up') {
    return receiver.rotation === opposite(direction) ? null : { kind: 'belt', id: receiver.id };
  }
  if (isSplitter(receiver.type)) return direction === receiver.rotation ? { kind: 'router', id: receiver.id } : null;
  if (receiver.type === 'merger') {
    return direction === opposite(receiver.rotation) ? null : { kind: 'router', id: receiver.id };
  }
  const inputs = portsOf(receiver).filter(port => port.kind === 'input');
  const entry = anyEdge ? inputs[0] : inputs.find(port => port.side === opposite(direction) && port.tile.x === next.x && port.tile.y === next.y);
  return entry ? { kind: 'stock', id: receiver.id } : null;
}

/** On the upper level, a unit goes on to another upper conveyor or down a ramp entered from behind. */
function upperReceiverOf(receiver: Machine | undefined, direction: Direction): BeltTarget | null {
  if (!receiver) return null;
  if (isConveyor(receiver.type)) return receiver.rotation === opposite(direction) ? null : { kind: 'belt', id: receiver.id };
  return receiver.type === 'ramp-down' && receiver.rotation === direction ? { kind: 'belt', id: receiver.id } : null;
}

function computeLinks(world: Layout): Links {
  const grid = new Map<number, Machine>();
  const upperGrid = new Map<number, Machine>();
  const inside = (tile: Tile) => tile.x >= 0 && tile.y >= 0 && tile.x < world.columns && tile.y < world.rows;
  const at = (tile: Tile) => inside(tile) ? grid.get(tile.y * world.columns + tile.x) : undefined;
  const above = (tile: Tile) => inside(tile) ? upperGrid.get(tile.y * world.columns + tile.x) : undefined;
  for (const machine of world.machines) {
    const { x, y, width, height } = footprintOf(machine);
    const { ground, upper } = layersOf(machine);
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) {
        if (ground) grid.set(row * world.columns + column, machine);
        if (upper) upperGrid.set(row * world.columns + column, machine);
      }
    }
  }
  const targetFrom = (tile: Tile, direction: Direction, upper = false, anyEdge = false) => {
    const next = neighbour(tile, direction);
    return upper ? upperReceiverOf(above(next), direction) : receiverOf(next, at(next), direction, anyEdge);
  };

  const feeds = new Map<number, Direction[]>();
  const feed = (target: BeltTarget | null, direction: Direction) => {
    if (target?.kind === 'belt') feeds.set(target.id, [...feeds.get(target.id) ?? [], direction]);
  };

  const speeds = new Map<number, number>();
  const conveyors = world.machines.flatMap(conveyor => {
    if (!isBelt(conveyor.type)) return [];
    const exit = conveyor.type === 'tunnel-entrance' ? tunnelExit(at, conveyor) : undefined;
    // Upper conveyors and the top of a ramp up lead on along the upper level.
    const target: BeltTarget | null = conveyor.type === 'tunnel-entrance'
      ? exit ? { kind: 'belt', id: exit.id } : null
      : targetFrom(conveyor, conveyor.rotation, conveyor.elevated === true || conveyor.type === 'ramp-up');
    const speed = isConveyor(conveyor.type) ? CONVEYOR_SPEEDS[conveyor.type] : isRamp(conveyor.type) ? ELEVATED.rampSpeed : TUNNEL.speed;
    feed(target, conveyor.rotation);
    speeds.set(conveyor.id, speed);
    return [{ id: conveyor.id, speed, target }];
  });

  const outputs = world.machines.flatMap(machine => {
    const recipe = machineRecipe(world, machine);
    // A receiving dock can reserve each output port to one item; its other ports then send everything else.
    // A nuclear plant's output sends only its waste, never its fuel.
    const waste = POWER_PLANTS[machine.type]?.waste;
    const filters = waste ? [waste] : machine.outputFilters ?? [];
    const reserved = filters.filter((item): item is ItemType => item !== null);
    let outputIndex = -1;
    return portsOf(machine).flatMap((port): Links['outputs'][number][] => {
      if (port.kind === 'input') return [];
      if (port.kind === 'output') outputIndex += 1;
      const filter = port.kind === 'output' ? filters[outputIndex] ?? null : null;
      const sorting = filter ? { filter } : reserved.length > 0 ? { reserved } : {};
      const target = targetFrom(port.tile, port.side);
      const product = port.kind === 'reject' ? recipe?.rejection?.item : recipe?.output;
      // A splitter or merger set against the port takes the units directly.
      if (target?.kind === 'router') return [{ id: machine.id, router: target.id, product, ...sorting }];
      if (target?.kind !== 'belt') return [];
      feed(target, port.side);
      return [{ id: machine.id, belt: target.id, product, ...sorting }];
    });
  });

  const machineOutputs = outputs;
  const routers = world.machines.filter(isRouter).map(router => {
    const [left, front, right] = routerSides(router.rotation);
    const outputSides = isSplitter(router.type) ? [left, front, right] : [front];
    const outputs = outputSides.map(side => {
      const target = targetFrom(router, side, false, true);
      if (target?.kind !== 'belt' && target?.kind !== 'stock') return null;
      feed(target, side);
      return target;
    });
    const inputSides = isSplitter(router.type) ? [opposite(front)] : [left, opposite(front), right];
    const inputs = inputSides.map(side => {
      const conveyor = at(neighbour(router, side));
      const link = conveyors.find(candidate => candidate.id === conveyor?.id);
      return link?.target?.kind === 'router' && link.target.id === router.id ? link.id : null;
    });
    const fed = inputSides.map((side, index) => inputs[index] !== null && inputs[index] !== undefined ||
      machineOutputs.some(output => output.router === router.id && output.id === at(neighbour(router, side))?.id));
    return { id: router.id, type: router.type, outputs, inputs, fed };
  });

  const producers = world.machines.flatMap(machine => {
    const recipe = machineRecipe(world, machine);
    return recipe ? [{ id: machine.id, recipe }] : [];
  });

  return { conveyors, outputs, routers, producers, feeds, speeds };
}

/** Highest level among the buildings of a type, 1 when none is upgraded. */
export function bestLevel(world: Pick<World, 'machines'>, type: Machine['type']): MachineLevel {
  return world.machines.reduce<MachineLevel>((best, machine) => machine.type === type && (machine.level ?? 1) > best ? machine.level ?? 1 : best, 1);
}

/** Exit a tunnel entrance leads to: the first exit facing its way, at most `TUNNEL.maxGap` tiles beyond it. */
function tunnelExit(at: (tile: Tile) => Machine | undefined, entrance: Machine): Machine | undefined {
  let tile: Tile = entrance;
  for (let distance = 1; distance <= TUNNEL.maxGap + 1; distance++) {
    tile = neighbour(tile, entrance.rotation);
    const found = at(tile);
    if (found?.rotation !== entrance.rotation) continue;
    if (found.type === 'tunnel-exit') return found;
    if (found.type === 'tunnel-entrance') return undefined;
  }
  return undefined;
}

/** Exit linked to a tunnel entrance, if any. */
export function tunnelExitOf(world: Layout, id: number): Machine | undefined {
  const target = linksOf(world).conveyors.find(conveyor => conveyor.id === id)?.target;
  return target?.kind === 'belt' ? world.machines.find(machine => machine.id === target.id && machine.type === 'tunnel-exit') : undefined;
}

/** Conveyors from an output belt to the place its units end up, and that place if it is a machine stock. */
interface FeedChain {
  readonly belts: readonly number[];
  readonly stock: number | null;
}

const chainCache = new WeakMap<Links, Map<number, FeedChain>>();

function feedChain(links: Links, belt: number): FeedChain {
  let chains = chainCache.get(links);
  if (!chains) {
    chains = new Map();
    chainCache.set(links, chains);
  }
  const cached = chains.get(belt);
  if (cached) return cached;
  const targets = new Map(links.conveyors.map(conveyor => [conveyor.id, conveyor.target]));
  const belts: number[] = [];
  let current: number | null = belt;
  let stock: number | null = null;
  while (current !== null && !belts.includes(current)) {
    belts.push(current);
    const target: BeltTarget | null | undefined = targets.get(current);
    current = target?.kind === 'belt' ? target.id : null;
    if (target?.kind === 'stock') stock = target.id;
  }
  const chain = { belts, stock };
  chains.set(belt, chain);
  return chain;
}

/**
 * Item a stock sends down a conveyor line that ends at a production machine: the ingredient the
 * machine lacks most once the units already on the line arrive. Nothing is sent when the machine
 * needs none of the stocked items, so a full ingredient cannot block the line for the others.
 */
function neededItem(stock: Inventory, recipe: Recipe, machineStock: Inventory, inTransit: Inventory, level: MachineLevel): ItemType | undefined {
  let best: ItemType | undefined;
  let bestRoom = 0;
  for (const item of ITEM_TYPES) {
    if ((stock[item] ?? 0) === 0 || (recipe.inputs[item] ?? 0) === 0) continue;
    const room = inputRoom(recipe, machineStock, item, level) - (inTransit[item] ?? 0);
    if (room > bestRoom) {
      best = item;
      bestRoom = room;
    }
  }
  return best;
}

export function linksOf(world: Layout): Links {
  const cached = linkCache.get(world.machines);
  const era = eraOf(world.progress);
  const chips = chipsOf(world.progress).join();
  if (cached && cached.design === world.design && cached.era === era && cached.chips === chips) return cached.links;
  const links = computeLinks(world);
  linkCache.set(world.machines, { design: world.design, era, chips, links });
  return links;
}

/** Target of a conveyor that would be placed at `tile` facing `direction`, used to preview connections. */
export function previewTarget(world: World, tile: Tile, direction: Direction, elevated = false): BeltTarget | null {
  const next = neighbour(tile, direction);
  const here = world.machines.filter(machine => {
    const { x, y, width, height } = footprintOf(machine);
    return next.x >= x && next.x < x + width && next.y >= y && next.y < y + height;
  });
  return elevated
    ? upperReceiverOf(here.find(machine => layersOf(machine).upper), direction)
    : receiverOf(next, here.find(machine => layersOf(machine).ground), direction);
}

/** Whether a machine fed through an input port takes one more unit of `item`. */
export function canReceive(
  world: Pick<World, 'machines' | 'stocks' | 'progress' | 'sales' | 'design' | 'research' | 'contracts'>,
  id: number,
  item: ItemType,
): boolean {
  const machine = world.machines.find(candidate => candidate.id === id);
  if (!machine) return false;
  if (machine.type === 'headquarters') return stillNeeded(world.progress, item) > 0;
  // A shipping dock assigned to a contract or the mission takes only what is still due.
  if (machine.type === 'shipping' && machine.contract !== undefined) return contractTakes(world.progress, world.contracts, machine.contract, item);
  // A routed shipping dock gathers any unit for its next shipment.
  if (machine.type === 'shipping' && machine.route) return holdCapacity(world.progress, world.research, machine) - inventoryTotal(world.stocks[id] ?? {}) > 0;
  if (machine.type === 'shipping') {
    return acceptsSale(world.sales, item) || (world.progress.career !== undefined && marketPrice(item) !== undefined);
  }
  if (machine.type === 'lab') return researchStillNeeded(world.progress, world.research, item) > 0;
  if (POWER_PLANTS[machine.type]) return fuelRoom(machine, world.stocks[id] ?? {}, item) > 0;
  const stock = world.stocks[id] ?? {};
  const recipe = machineRecipe(world, machine);
  if (recipe) return inputRoom(recipe, stock, item, machine.level) > 0;
  return holdCapacity(world.progress, world.research, machine) - inventoryTotal(stock) > 0;
}

function beltHasRoom(belt: readonly BeltItem[] | undefined, entry = 0): boolean {
  const tail = belt?.[belt.length - 1];
  return !tail || tail.position - entry >= CONVEYOR.spacingUnits;
}

const EMPTY_ROUTER: RouterState = { held: null, cursor: 0 };

function withoutItems(stock: Inventory, items: readonly ItemType[]): Inventory {
  const rest: Partial<Record<ItemType, number>> = { ...stock };
  for (const item of items) delete rest[item];
  return rest;
}

const ANY_RULES: readonly SmartRule[] = [{ mode: 'any' }, { mode: 'any' }, { mode: 'any' }];

/**
 * Output (0 left, 1 front, 2 right) a smart splitter gives `item` to, or null while none can take it.
 * Outputs whose rule matches the item are served in turn from `cursor`: listed items, any unit, or the
 * rest (items no output lists). When none of them can take it, the overflow outputs are tried in order.
 */
export function smartOutput(
  rules: readonly SmartRule[] | undefined, item: ItemType, cursor: number, canTake: (index: number) => boolean,
): number | null {
  const list = rules ?? ANY_RULES;
  const listed = list.some(rule => rule.mode === 'items' && rule.items?.includes(item));
  const matches = (rule: SmartRule) => rule.mode === 'any' || (rule.mode === 'items' && rule.items?.includes(item) === true) ||
    (rule.mode === 'rest' && !listed);
  for (let offset = 0; offset < 3; offset++) {
    const index = (cursor + offset) % 3;
    const rule = list[index];
    if (rule && matches(rule) && canTake(index)) return index;
  }
  for (let index = 0; index < 3; index++) {
    if (list[index]?.mode === 'overflow' && canTake(index)) return index;
  }
  return null;
}
const IDLE: ProductionState = { batch: null, output: {} };

function batchOutput(recipe: Recipe, produced: Inventory, every: number | null): ItemType {
  const rejection = recipe.rejection;
  if (!rejection || every === null) return recipe.output;
  const started = (produced[recipe.output] ?? 0) + (produced[rejection.item] ?? 0);
  return (started + 1) % every === 0 ? rejection.item : recipe.output;
}


/**
 * Advances the workshop by one tick.
 * A unit occupies positions 0 to length - 1 on its belt. When its next move reaches the length,
 * it enters the next belt (keeping the overflow), a machine through an input port, or waits at the end.
 * Order: conveyors in ascending id (front unit transfer, then movement); splitters and mergers
 * in ascending id (hand out the held unit, then take a waiting unit); production machines in ascending id
 * (advance the batch, store the finished unit, start a new batch); machine outputs in ascending id;
 * finally the active milestone is completed if all its parts have arrived.
 * A unit that changed place during the tick does not move again before the next tick.
 */
/**
 * Advances the company by one tick: every site abroad moves its layout first, then the home
 * workshop moves its own and runs the company calendars (research, bills, career, staff).
 */
export function step(world: World): World {
  // A bankrupt company is frozen: the game is over.
  if (world.progress.career?.bankrupt) return world;
  let current = world;
  for (const site of world.sites) current = withSite(current, stepLayout(siteView(current, site.region), false));
  return stepLayout(current, true);
}

/** Moves one layout by one tick; `company` also runs the calendars shared by every site. */
function stepLayout(world: World, company: boolean): World {
  const { lengthUnits, spacingUnits } = CONVEYOR;
  const links = linksOf(world);
  const machines = new Map(world.machines.map(machine => [machine.id, machine]));
  const arrived = new Set<number>();
  let belts = world.belts;
  let stocks = world.stocks;
  let routers = world.routers;
  let production = world.production;
  let finished = world.finished;
  let progress = world.progress;
  let sales = world.sales;
  let research: ResearchState = world.research;
  let contracts = world.contracts;
  let staff = world.staff;
  let wear = world.wear;
  let ledger = world.ledger;
  let capitalCents = world.capitalCents;
  let nextItemId = world.nextItemId;

  const setBelt = (id: number, units: readonly BeltItem[]) => {
    const copy = belts === world.belts ? { ...belts } : belts as Record<string, readonly BeltItem[]>;
    if (units.length > 0) copy[id] = units;
    else delete copy[id];
    belts = copy;
  };
  const enterBelt = (id: number, unit: BeltItem) => {
    setBelt(id, [...belts[id] ?? [], unit]);
    arrived.add(unit.id);
  };
  const setStock = (id: number, change: (stock: Inventory) => Inventory) => {
    const copy = stocks === world.stocks ? { ...stocks } : stocks as Record<string, Inventory>;
    const next = change(copy[id] ?? {});
    if (inventoryTotal(next) > 0) copy[id] = next;
    else delete copy[id];
    stocks = copy;
  };
  const setRouter = (id: number, state: RouterState) => {
    const copy = routers === world.routers ? { ...routers } : routers as Record<string, RouterState>;
    if (state.held || state.cursor !== 0) copy[id] = state;
    else delete copy[id];
    routers = copy;
  };
  const setProduction = (id: number, state: ProductionState) => {
    const copy = production === world.production ? { ...production } : production as Record<string, ProductionState>;
    if (state.batch || inventoryTotal(state.output) > 0) copy[id] = state;
    else delete copy[id];
    production = copy;
  };
  const record = (change: Partial<Ledger>) => { ledger = { ...ledger, ...change }; };
  const accepts = (target: BeltTarget | null, item: ItemType, entry = 0) =>
    target?.kind === 'belt' ? beltHasRoom(belts[target.id], entry)
      : target?.kind === 'stock' && canReceive({ machines: world.machines, stocks, progress, sales, design: world.design, research, contracts }, target.id, item);
  const deliver = (target: BeltTarget, unit: { id: number; item: ItemType }, entry = 0) => {
    if (target.kind === 'belt') {
      enterBelt(target.id, { ...unit, position: entry });
    } else if (machines.get(target.id)?.type === 'headquarters' && progress.active) {
      const active = progress.active;
      progress = {
        ...progress,
        delivered: { ...progress.delivered, [active]: addItems(progress.delivered[active] ?? {}, unit.item, 1) },
      };
      record({ delivered: addItems(ledger.delivered, unit.item, 1) });
    } else if (machines.get(target.id)?.type === 'lab' && research.active) {
      const active = research.active;
      research = {
        ...research,
        delivered: { ...research.delivered, [active]: addItems(research.delivered[active] ?? {}, unit.item, 1) },
      };
      record({ delivered: addItems(ledger.delivered, unit.item, 1) });
    } else if (machines.get(target.id)?.type === 'shipping' && machines.get(target.id)?.contract !== undefined) {
      const result = deliverToContract(progress, contracts, machines.get(target.id)!.contract!, unit.item, world.tick + 1);
      contracts = result.state;
      capitalCents += result.earnedCents;
    } else if (machines.get(target.id)?.type === 'shipping' && machines.get(target.id)?.route) {
      setStock(target.id, stock => addItems(stock, unit.item, 1));
    } else if (machines.get(target.id)?.type === 'shipping' && progress.career && !acceptsSale(sales, unit.item) && world.region) {
      // Abroad, a site sells to the local wholesaler at the local reference price.
      const price = localWholesalePrice(unit.item, world.region);
      capitalCents += price;
      progress = { ...progress, career: sellLocally(progress.career, unit.item, price) };
    } else if (machines.get(target.id)?.type === 'shipping' && progress.career && !acceptsSale(sales, unit.item)) {
      // The wholesaler buys career components at the market price, one unit at a time.
      // Salespeople and an upgraded headquarters raise wholesale prices.
      const bonus = salesBonusPercent(world) + UTILITY_LEVELS[bestLevel(world, 'headquarters')].wholesalePercent;
      capitalCents += wholesalePrice(unit.item, bonus, marketPercent(progress.career, unit.item));
      progress = { ...progress, career: sellToMarket(progress.career, unit.item, bonus) };
    } else if (machines.get(target.id)?.type === 'shipping' && sales.active) {
      const { terms, delivered } = sales.active;
      const total = delivered + 1;
      // A career contract counts on its PC market once the unit is delivered.
      const career = progress.career;
      if (career && terms.model !== 'custom') {
        progress = { ...progress, career: { ...career, competition: recordSale(career.competition, marketOfModel(terms.model), 1) } };
      }
      if (total === terms.units) {
        capitalCents += terms.units * terms.unitPriceCents;
        // A contract finished before its due date raises the company's reputation.
        const finished = progress.career;
        if (finished && sales.active.dueTick !== undefined && !sales.active.late) {
          const { competition } = finished;
          progress = { ...progress, career: { ...finished, competition: { ...competition, reputation: clampReputation(competition.reputation + MARKETING.reputation.onTime) } } };
        }
        sales = { active: null, completed: [...sales.completed, terms] };
      } else {
        sales = { ...sales, active: { terms, delivered: total } };
      }
    } else {
      setStock(target.id, stock => addItems(stock, unit.item, 1));
    }
  };

  const tick = world.tick + 1;
  let deliveries = world.deliveries;
  // Each layout receives the lots ordered for its own docks.
  if (deliveries.some(delivery => delivery.dueTick <= tick && machines.has(delivery.dockId))) {
    deliveries = deliveries.filter(delivery => {
      if (delivery.dueTick > tick || !machines.has(delivery.dockId)) return true;
      setStock(delivery.dockId, stock => addItems(stock, delivery.item, PURCHASE.lotSize));
      record({ purchased: addItems(ledger.purchased, delivery.item, PURCHASE.lotSize) });
      return false;
    });
  }

  // Transfers between sites: arrivals at this layout's docks, then the daily departures of its routed docks.
  let transfers = world.transfers;
  const here = placeOf(world.region);
  if (transfers.list.some(transfer => transfer.to === here && transfer.dueTick <= tick)) {
    const list = [];
    for (const transfer of transfers.list) {
      if (transfer.to !== here || transfer.dueTick > tick) {
        list.push(transfer);
        continue;
      }
      const dock = machines.get(transfer.dockId);
      if (dock?.type === 'receiving') {
        if (dockSpace({ ...world, stocks, deliveries }, dock.id) >= transfer.units) setStock(dock.id, stock => addItems(stock, transfer.item, transfer.units));
        else list.push({ ...transfer, dueTick: tick + TRANSFER.retryTicks });
        continue;
      }
      // The dock was demolished on the way: the goods are lost.
      record({ discarded: addItems(ledger.discarded, transfer.item, transfer.units) });
    }
    transfers = { ...transfers, list };
  }
  if (tick % TRANSFER.dispatchTicks === 0) {
    for (const dock of world.machines) {
      const stock = stocks[dock.id];
      if (dock.type !== 'shipping' || !dock.route || !stock) continue;
      const cost = transferCost(here, dock.route.to, dock.route.mode, stock);
      if (capitalCents < cost) continue;
      capitalCents -= cost;
      const dueTick = tick + transferTicks(here, dock.route.to, dock.route.mode);
      let { nextId } = transfers;
      const sent = [];
      for (const [item, units] of Object.entries(stock) as [ItemType, number][]) {
        sent.push({ id: nextId, item, units, from: here, to: dock.route.to, dockId: dock.route.dockId, dueTick });
        nextId += 1;
      }
      transfers = { list: [...transfers.list, ...sent], nextId, spentCents: transfers.spentCents + cost };
      setStock(dock.id, () => ({}));
    }
  }

  for (const { id, speed, target } of links.conveyors) {
    let units = belts[id];
    if (!units) continue;
    const front = units[0];
    if (front && front.position + speed >= lengthUnits && !arrived.has(front.id) && target?.kind !== 'router') {
      const entry = front.position + speed - lengthUnits;
      if (target && accepts(target, front.item, entry)) {
        deliver(target, front, entry);
        units = units.slice(1);
      }
    }

    let limit = lengthUnits - 1;
    let changed = units !== belts[id];
    const moved = units.map(unit => {
      if (arrived.has(unit.id)) {
        limit = unit.position - spacingUnits;
        return unit;
      }
      const position = Math.max(unit.position, Math.min(unit.position + speed, limit));
      limit = position - spacingUnits;
      if (position === unit.position) return unit;
      changed = true;
      return { ...unit, position };
    });
    if (changed) setBelt(id, moved);
  }

  for (const router of links.routers) {
    let { held, cursor } = routers[router.id] ?? EMPTY_ROUTER;
    if (held && !arrived.has(held.id)) {
      if (router.type === 'merger') {
        const target = router.outputs[0] ?? null;
        if (target && accepts(target, held.item)) {
          deliver(target, held);
          held = null;
        }
      } else if (router.type === 'smart-splitter') {
        const index = smartOutput(machines.get(router.id)?.rules, held.item, cursor, index => {
          const target = router.outputs[index] ?? null;
          return target !== null && accepts(target, held!.item);
        });
        if (index !== null) {
          deliver(router.outputs[index]!, held);
          held = null;
          cursor = (index + 1) % 3;
        }
      } else {
        // A filtered component only takes its output; other units avoid every filtered output.
        const filters = machines.get(router.id)?.filters ?? [];
        const filter = filters.find(candidate => candidate.item === held?.item);
        const filterIndex = filter ? ROUTER_SIDES.indexOf(filter.output) : -1;
        const filtered = filter !== undefined;
        const reserved = new Set(filters.map(candidate => ROUTER_SIDES.indexOf(candidate.output)));
        for (let offset = 0; offset < 3; offset++) {
          const index = filtered ? filterIndex : (cursor + offset) % 3;
          if (!filtered && reserved.has(index)) continue;
          const target = router.outputs[index] ?? null;
          if (target && accepts(target, held.item)) {
            deliver(target, held);
            held = null;
            if (!filtered) cursor = (index + 1) % 3;
            break;
          }
          if (filtered) break;
        }
      }
    }
    if (!held) {
      const count = router.inputs.length;
      // An upgraded merger serves its priority input first, then the others in turn.
      const priority = router.type === 'merger' ? machines.get(router.id)?.priority : undefined;
      const first = priority ? MERGER_INPUTS.indexOf(priority) : -1;
      for (let attempt = first >= 0 ? -1 : 0; attempt < count; attempt++) {
        const offset = Math.max(0, attempt);
        const index = attempt < 0 ? first : (cursor + offset) % count;
        const conveyor = router.inputs[index];
        const front = conveyor === null || conveyor === undefined ? undefined : belts[conveyor]?.[0];
        if (conveyor === null || conveyor === undefined || !front || arrived.has(front.id)) continue;
        if (front.position + (links.speeds.get(conveyor) ?? 1) < lengthUnits) continue;
        setBelt(conveyor, (belts[conveyor] ?? []).slice(1));
        held = { id: front.id, item: front.item };
        arrived.add(front.id);
        if (router.type === 'merger' && attempt >= 0) cursor = (index + 1) % count;
        break;
      }
    }
    const previous = routers[router.id] ?? EMPTY_ROUTER;
    if (held !== previous.held || cursor !== previous.cursor) setRouter(router.id, { held, cursor });
  }

  const required = staffRequired(progress);
  for (const { id, recipe } of links.producers) {
    const previous = production[id] ?? IDLE;
    const operator = operatorOf(staff, id);
    let { batch, output } = previous;
    if (batch && batch.remaining > 0) batch = { ...batch, remaining: batch.remaining - 1 };
    const machine = machines.get(id);
    if (batch && batch.remaining === 0 && (output[batch.item] ?? 0) < outputCapacity(machine?.level)) {
      output = addItems(output, batch.item, 1);
      finished = addItems(finished ?? {}, batch.item, 1);
      batch = null;
      // Each finished batch wears the machine, up to the breakdown.
      if (world.utilities.enabled && machine) {
        wear = { ...wear, [id]: Math.min(WEAR.breakdown, (wear[id] ?? 0) + LEVELS[machine.level ?? 1].wearPerBatch) };
      }
    }
    const stock = stocks[id] ?? {};
    // A well head draws gas only near a running pressurizer.
    const ready = Object.entries(recipe.inputs).every(([item, count]) => (stock[item as ItemType] ?? 0) >= (count ?? 0)) &&
      (machine?.type !== 'well-extractor' || pressurized(world, machine));
    // Without an operator where staffing is required, without power or broken down, no new batch starts.
    const duration = machine ? productionTicks({ ...world, wear }, machine, recipe, operator?.skill) : null;
    if (!batch && ready && (operator || !required) && duration !== null) {
      const item = batchOutput(recipe, ledger.produced, machine ? rejectionFor(world, machine, recipe) : null);
      setStock(id, current => ITEM_TYPES.reduce(
        (remaining, item) => (recipe.inputs[item] ? addItems(remaining, item, -(recipe.inputs[item] ?? 0)) : remaining),
        current,
      ));
      record({
        consumed: mergeInventories(ledger.consumed, recipe.inputs),
        produced: addItems(ledger.produced, item, 1),
      });
      batch = { item, remaining: duration, duration };
    }
    if (batch !== previous.batch || output !== previous.output) setProduction(id, { batch, output });
  }

  const producerRecipes = new Map(links.producers.map(producer => [producer.id, producer.recipe]));
  for (const { id, belt, router, product, filter, reserved } of links.outputs) {
    // Each production port releases its own finished item. Ordinary storage releases mixed stock; a dock port
    // reserved to an item releases only it, and the dock's other ports leave the reserved items alone.
    const fromProduction = product ? production[id] ?? IDLE : null;
    const stock = reserved ? withoutItems(stocks[id] ?? {}, reserved) : stocks[id] ?? {};
    let item: ItemType | undefined;
    if (product) item = (fromProduction?.output[product] ?? 0) > 0 ? product : undefined;
    else if (filter) item = (stocks[id]?.[filter] ?? 0) > 0 ? filter : undefined;
    else if (belt === undefined) item = mostStocked(stock);
    else {
      const chain = feedChain(links, belt ?? -1);
      const consumer = chain.stock === null ? undefined : producerRecipes.get(chain.stock);
      if (consumer && chain.stock !== null) {
        const inTransit = chain.belts.reduce<Inventory>(
          (units, conveyor) => (belts[conveyor] ?? []).reduce((total, unit) => addItems(total, unit.item, 1), units), {},
        );
        item = neededItem(stock, consumer, stocks[chain.stock] ?? {}, inTransit, machines.get(chain.stock)?.level ?? 1);
      } else item = mostStocked(stock);
    }
    // Fluids leave through pipes only.
    if (!item || isFluid(item) || nextItemId >= Number.MAX_SAFE_INTEGER) continue;
    if (router !== undefined ? routers[router]?.held : belt === undefined || !beltHasRoom(belts[belt])) continue;
    if (fromProduction) setProduction(id, { ...fromProduction, output: addItems(fromProduction.output, item, -1) });
    else setStock(id, current => addItems(current, item, -1));
    if (router !== undefined) setRouter(router, { ...routers[router] ?? EMPTY_ROUTER, held: { id: nextItemId, item } });
    else if (belt !== undefined) enterBelt(belt, { id: nextItemId, item, position: 0 });
    nextItemId += 1;
  }

  // Power plants burn one set of fuel at a time and leave their waste in stock for the output port.
  let burners = world.burners;
  if (world.utilities.enabled) {
    for (const machine of world.machines) {
      const plant = POWER_PLANTS[machine.type];
      if (!plant) continue;
      let remaining = burners?.[machine.id] ?? 0;
      if (remaining > 0) remaining -= 1;
      if (remaining === 0) {
        const stock = stocks[machine.id] ?? {};
        const fueled = Object.entries(plant.fuels).every(([item, count]) => (stock[item as ItemType] ?? 0) >= (count ?? 0));
        const wasteRoom = !plant.waste || (stock[plant.waste] ?? 0) < PLANT_BUFFERS.waste;
        if (fueled && wasteRoom) {
          setStock(machine.id, current => ITEM_TYPES.reduce(
            (left, item) => (plant.fuels[item] ? addItems(left, item, -(plant.fuels[item] ?? 0)) : left), current,
          ));
          record({ consumed: mergeInventories(ledger.consumed, plant.fuels) });
          if (plant.waste) {
            const waste = plant.waste;
            setStock(machine.id, current => addItems(current, waste, 1));
            record({ produced: addItems(ledger.produced, waste, 1) });
          }
          remaining = plant.burnTicks;
        }
      }
      if (remaining !== (burners?.[machine.id] ?? 0)) {
        const next: Record<string, number> = { ...burners };
        if (remaining > 0) next[machine.id] = remaining;
        else delete next[machine.id];
        burners = Object.keys(next).length > 0 ? next : undefined;
      }
    }
  }

  // Pipes move fluids once a second: from the outputs of pumps and plants to the machines that use them,
  // the surplus into tanks, then from tanks to machines still short; at most `unitsPerSecond` of each fluid.
  if (tick % TIME.ticksPerSecond === 0 && world.pipes?.length) {
    for (const network of pipeNetworks(world)) {
      for (const fluid of FLUIDS) {
        let budget = PIPES.unitsPerSecond;
        const isTank = (id: number) => machines.get(id)?.type === 'fluid-tank';
        const room = (id: number) => {
          const machine = machines.get(id);
          if (!machine) return 0;
          if (isTank(id)) return holdCapacity(progress, research, machine) - inventoryTotal(stocks[id] ?? {});
          const recipe = producerRecipes.get(id);
          return recipe ? Math.max(0, inputRoom(recipe, stocks[id] ?? {}, fluid, machine.level)) : fuelRoom(machine, stocks[id] ?? {}, fluid);
        };
        const sources = network.machines.filter(id => !isTank(id) && (production[id]?.output[fluid] ?? 0) > 0);
        const tanks = network.machines.filter(isTank);
        const users = network.machines.filter(id => !isTank(id));
        const move = (from: readonly number[], fromTanks: boolean, to: readonly number[]) => {
          for (const sink of to) {
            let wanted = Math.min(room(sink), budget);
            for (const source of from) {
              if (wanted <= 0) break;
              if (source === sink) continue;
              const held = fromTanks ? stocks[source]?.[fluid] ?? 0 : production[source]?.output[fluid] ?? 0;
              const units = Math.min(held, wanted);
              if (units <= 0) continue;
              if (fromTanks) setStock(source, current => addItems(current, fluid, -units));
              else {
                const state = production[source]!;
                setProduction(source, { ...state, output: addItems(state.output, fluid, -units) });
              }
              setStock(sink, current => addItems(current, fluid, units));
              wanted -= units;
              budget -= units;
            }
          }
        };
        move(sources, false, users);
        move(sources, false, tanks);
        move(tanks, true, users);
      }
    }
  }

  // Company calendars run once per tick, with the home workshop.
  if (company) {
    // The contracts board is renewed every month.
    contracts = refreshContracts({ ...world, progress, research }, contracts, tick);
    // Research: the running analysis advances while a laboratory stands, then the next project whose
    // parts have all arrived starts its analysis.
    if (research.analysing && world.machines.some(machine => machine.type === 'lab')) {
      // Equipped researchers each add one tick of analysis.
      // An upgraded laboratory analyses faster: one extra tick every other tick at Mk2, every tick at Mk3.
      const percent = UTILITY_LEVELS[bestLevel(world, 'lab')].analysisPercent;
      const upgrade = Math.floor(tick * (percent - 100) / 100) - Math.floor((tick - 1) * (percent - 100) / 100);
      const remaining = Math.max(0, research.analysing.remaining - 1 - upgrade - researchBoost(world));
      research = remaining > 0
        ? { ...research, analysing: { ...research.analysing, remaining } }
        : finishAnalysis(progress, research, research.analysing.id);
    }
    if (research.active && !research.analysing && researchPartsDone(progress, research, research.active)) {
      const started = research.active;
      const delivered = { ...research.delivered };
      delete delivered[started];
      research = { ...research, active: null, delivered, analysing: { id: started, remaining: projectTicks(started) } };
    }

    if (progress.active && milestoneDone(progress, progress.active)) {
      const done = progress.active;
      const delivered = { ...progress.delivered };
      delete delivered[done];
      progress = { ...progress, completed: [...progress.completed, done], active: null, delivered };
      // An upgraded headquarters adds a share to the reward.
      const bonus = Math.floor(MILESTONES[done].rewardCents * UTILITY_LEVELS[bestLevel(world, 'headquarters')].rewardPercent / 100);
      capitalCents += MILESTONES[done].rewardCents + bonus;
      if (bonus > 0) progress = { ...progress, rewardBonusCents: (progress.rewardBonusCents ?? 0) + bonus };
      if (!required && staffRequired(progress)) staff = assignBaseOperators(staff, world.machines);
    }

    // Technicians service the most worn machines.
    if (world.utilities.enabled && tick % ROLE_EFFECTS.repairTicks === 0 && Object.keys(wear).length > 0) {
      wear = technicianRepairs(world, wear);
    }
  }

  // Storekeepers order one express lot of a missing item for their dock.
  if (tick % ROLE_EFFECTS.restockTicks === 0) {
    for (const dock of world.machines) {
      if (dock.type !== 'receiving' || !dock.restock || operatorOf(staff, dock.id)?.role !== 'storekeeper') continue;
      const stock = stocks[dock.id] ?? {};
      const item = restockItem(world, dock, stock);
      const cost = item && orderCost(item, 'express', regionalMaterialPercent(world), scarceItems(world));
      if (!item || cost === undefined || capitalCents < cost || dockSpace({ ...world, stocks, deliveries }, dock.id) < PURCHASE.lotSize) continue;
      capitalCents -= cost;
      setStock(dock.id, current => addItems(current, item, PURCHASE.lotSize));
      record({
        purchased: addItems(ledger.purchased, item, PURCHASE.lotSize),
        purchaseSpentCents: ledger.purchaseSpentCents + cost,
      });
    }
  }

  let utilities = world.utilities;
  if (company) {
    // One electricity bill for every site.
    // Each site pays the industrial electricity price of its region.
    const siteBills = world.sites.reduce((total, site) => total + Math.ceil(
      monthlyPowerBill({ ...siteView(world, site.region), utilities: { ...world.utilities, cut: false } }) * REGIONS[site.region].powerPercent / 100,
    ), 0);
    const billed = advanceUtilities({ ...world, wear }, tick, capitalCents, siteBills);
    utilities = billed.utilities;
    capitalCents = billed.capitalCents;

    if (progress.career) {
      let career;
      ({ career, capitalCents } = advanceCareer(progress.career, tick, capitalCents, ledger.produced['pc-professional-rejected'] ?? 0));
      // A contract still open on its due date costs reputation once.
      const due = sales.active?.dueTick;
      if (sales.active && due !== undefined && !sales.active.late && tick >= due) {
        sales = { ...sales, active: { ...sales.active, late: true } };
        career = { ...career, competition: { ...career.competition, reputation: clampReputation(career.competition.reputation - MARKETING.reputation.late) } };
      }
      // Factories abroad: monthly production, then shipments reaching home.
      const docks: DockAccess = {
        space: id => world.machines.some(machine => machine.id === id && machine.type === 'receiving')
          ? dockSpace({ ...world, stocks, deliveries }, id) : -1,
        deliver: (id, item, units) => setStock(id, current => addItems(current, item, units)),
      };
      let abroad;
      let exported;
      ({ abroad, capitalCents, sold: exported } = advanceAbroad(
        career.abroad, tick, capitalCents, { era: career.era, behind: erasBehind(career), prices: career.competition.prices }, docks,
      ));
      if (abroad !== career.abroad) career = { ...career, abroad };
      // Goods sold to the home wholesaler count on the home markets.
      for (const [item, units] of Object.entries(exported) as [SubsidiaryProduct, number][]) {
        career = { ...career, competition: recordSale(career.competition, marketOfProduct(item), units) };
      }
      if (career !== progress.career) progress = { ...progress, career };
    }

    ({ staff, capitalCents } = advanceStaff(staff, tick, capitalCents, () => ({
      rested: staffRested({ ...world, staff }), poolSize: poolSizeOf(world), managerMorale: managerMorale({ ...world, staff }) + plantMorale(world),
      payrollCents: regionalPayroll({ ...world, staff }),
    })));
  }

  const next: World = {
    ...world, tick, capitalCents, belts, stocks, routers, production, progress, sales, deliveries, research, staff, ledger, nextItemId, contracts,
    ...(finished ? { finished } : {}),
    energy: advanceEnergy(world),
    wear, utilities, transfers,
  };
  if (burners) return burners === world.burners ? next : { ...next, burners };
  if (!next.burners) return next;
  const withoutBurners = { ...next };
  delete (withoutBurners as { burners?: World['burners'] }).burners;
  return withoutBurners;
}

export type BeltStatus = 'empty' | 'moving' | 'blocked';

export function beltTarget(world: World, id: number): BeltTarget | null {
  return linksOf(world).conveyors.find(conveyor => conveyor.id === id)?.target ?? null;
}

export function beltStatus(world: World, id: number): BeltStatus {
  const front = world.belts[id]?.[0];
  if (!front) return 'empty';
  const next = front.position + (linksOf(world).speeds.get(id) ?? 1);
  if (next < CONVEYOR.lengthUnits) return 'moving';
  const target = beltTarget(world, id);
  const accepts = target?.kind === 'belt'
    ? beltHasRoom(world.belts[target.id], next - CONVEYOR.lengthUnits)
    : target?.kind === 'stock' ? canReceive(world, target.id, front.item)
      : target?.kind === 'router' && !world.routers[target.id]?.held;
  return accepts ? 'moving' : 'blocked';
}

export type ProductionStatus = 'working' | 'starved' | 'blocked' | 'reject-blocked' | 'unstaffed' | 'unpowered' | 'broken';

/** Working while a batch runs; blocked when a finished unit cannot leave; starved when inputs are missing. */
export function productionStatus(world: World, id: number): ProductionStatus {
  const batch = world.production[id]?.batch;
  const machine = world.machines.find(candidate => candidate.id === id);
  if (!batch) {
    if (machine && brokenDown(world, machine)) return 'broken';
    if (machine && world.utilities.enabled && powerRatio(world, machine) <= 0) return 'unpowered';
    return staffRequired(world.progress) && !operatorOf(world.staff, id) ? 'unstaffed' : 'starved';
  }
  if (batch.remaining > 0) return 'working';
  const rejected = machine && recipeOf(machine.type, machine.model)?.rejection?.item;
  return batch.item === rejected ? 'reject-blocked' : 'blocked';
}

/** Connected outputs and inputs of a splitter or merger. */
export function routerLinks(world: World, id: number): RouterLinks | undefined {
  return linksOf(world).routers.find(router => router.id === id);
}

/** Ports of a machine with whether a conveyor is attached in a compatible direction. */
export function portConnections(world: World, machine: Machine): (WorldPort & { readonly connected: boolean })[] {
  const links = linksOf(world);
  return portsOf(machine).map(port => {
    const next = neighbour(port.tile, port.side);
    const conveyor = world.machines.find(candidate =>
      isBelt(candidate.type) && layersOf(candidate).ground && candidate.type !== 'tunnel-exit' && candidate.type !== 'ramp-down' &&
      candidate.x === next.x && candidate.y === next.y);
    const connected = port.kind === 'input'
      ? conveyor?.rotation === opposite(port.side)
      : conveyor !== undefined && links.outputs.some(output => output.id === machine.id && output.belt === conveyor.id);
    // An output port can also feed a splitter or merger set against it.
    const router = port.kind !== 'input' && links.outputs.some(output => output.id === machine.id && output.router !== undefined &&
      world.machines.some(candidate => candidate.id === output.router && candidate.x === next.x && candidate.y === next.y));
    return { ...port, connected: connected || router };
  });
}

/** Parts still missing for a milestone, by item. */
export function missingParts(progress: Progress, id: keyof typeof MILESTONES): Inventory {
  const delivered = progress.delivered[id] ?? {};
  return ITEM_TYPES.reduce<Inventory>((missing, item) => {
    const required = MILESTONES[id].cost[item] ?? 0;
    const left = required - (delivered[item] ?? 0);
    return left > 0 ? addItems(missing, item, left) : missing;
  }, {});
}
