import { ALTERNATE_RECIPES, ITEM_TYPES, MACHINE_TYPES, PRODUCT_MODELS, TIME, isComponentMachine } from '@silicon-empire/game-data';
import type { ItemType, ProductionCadence, Recipe } from '@silicon-empire/game-data';
import { linksOf, productionStatus } from './logistics';
import type { ProductionStatus } from './logistics';
import { powerRatio, powerUse } from './power';
import { modelUnlocked } from './progress';
import { batchTicks } from './staff';
import { ROUTER_SIDES, depositsOf, machineRecipe, machineUnlocked } from './world';
import type { Machine, World } from './world';

export const MINUTE_TICKS = 60 * TIME.ticksPerSecond;

type RecipeSelection = Pick<Machine, 'type' | 'model' | 'ore' | 'purity' | 'alternateRecipe'>;

export interface ProductionOption extends RecipeSelection {
  readonly key: string;
  readonly recipe: Recipe;
}

/** Recipes available on the shown layout, even before the player builds a line. */
export function productionOptions(world: World): ProductionOption[] {
  const options = new Map<string, ProductionOption>();
  const add = (machine: RecipeSelection) => {
    const recipe = machineRecipe(world, machine);
    if (!recipe) return;
    const key = [machine.type, machine.model, machine.ore, machine.purity, machine.alternateRecipe].join('/');
    options.set(key, { ...machine, recipe, key });
  };
  const models = PRODUCT_MODELS.filter(model => modelUnlocked(world.progress, model));
  for (const type of MACHINE_TYPES) {
    if (!machineUnlocked(world, type)) continue;
    if (type === 'extractor') {
      for (const { ore, purity } of depositsOf(world)) add({ type, ore, purity });
    } else if (isComponentMachine(type)) {
      add({ type });
      if (ALTERNATE_RECIPES[type]) add({ type, alternateRecipe: true });
    } else {
      for (const model of models) add({ type, model });
    }
  }
  return [...options.values()];
}

/** Expected good units per simulated minute, accounting for a deterministic reject rhythm. */
export function unitsPerMinute(ticks: number, rejectEvery?: number | null): number {
  const yieldRatio = rejectEvery ? (rejectEvery - 1) / rejectEvery : 1;
  return MINUTE_TICKS * yieldRatio / ticks;
}

/** Size a line of healthy, fully powered Mk1 machines to make the target output. */
export function planProduction(option: ProductionOption, cadence: ProductionCadence, target: number) {
  const { recipe, type, purity } = option;
  const ticks = batchTicks(recipe, { cadence, purity });
  const each = unitsPerMinute(ticks, recipe.rejection?.every);
  const machines = Math.ceil(target / each);
  const batchesPerMinute = target / each * unitsPerMinute(ticks);
  const inputs = ITEM_TYPES.flatMap(item => {
    const quantity = recipe.inputs[item];
    return quantity ? [{ item, rate: batchesPerMinute * quantity }] : [];
  });
  return { each, machines, inputs, demandKw: machines * powerUse({ type, cadence }) };
}

interface ProductionIssue {
  readonly machine: Machine;
  readonly reason: Exclude<ProductionStatus, 'working'> | 'low-power';
  readonly missing: readonly { readonly item: ItemType; readonly count: number }[];
}

function issueAt(world: World, machine: Machine, recipe: Recipe): ProductionIssue | undefined {
  const state = productionStatus(world, machine.id);
  if (state === 'starved') {
    const stock = world.stocks[machine.id] ?? {};
    const missing = ITEM_TYPES.flatMap(item => {
      const count = (recipe.inputs[item] ?? 0) - (stock[item] ?? 0);
      return count > 0 ? [{ item, count }] : [];
    });
    if (missing.length > 0) return { machine, reason: state, missing };
  } else if (state !== 'working') {
    return { machine, reason: state, missing: [] };
  }
  const power = powerRatio(world, machine);
  return power > 0 && power < 1 ? { machine, reason: 'low-power', missing: [] } : undefined;
}

/** Find a blocked supplier of this ingredient along the links that can carry it. */
function upstreamIssue(world: World, destination: number, item: ItemType, machines: ReadonlyMap<number, Machine>): ProductionIssue | undefined {
  const { conveyors, outputs, routers } = linksOf(world);
  const incoming = new Map<number, number[]>();
  const connect = (from: number, to: number | undefined) => {
    if (to === undefined) return;
    const previous = incoming.get(to);
    if (previous) previous.push(from);
    else incoming.set(to, [from]);
  };
  for (const belt of conveyors) connect(belt.id, belt.target?.id);
  for (const { id, belt, router, product } of outputs) {
    if (product === undefined || product === item) connect(id, belt ?? router);
  }
  for (const router of routers) {
    const filters = machines.get(router.id)?.filters ?? [];
    const filter = filters.find(candidate => candidate.item === item);
    router.outputs.forEach((target, index) => {
      const side = ROUTER_SIDES[index];
      const usable = filter ? side === filter.output : !filters.some(candidate => candidate.output === side);
      if (usable) connect(router.id, target?.id);
    });
  }

  // A loop can occur on a conveyor layout. Visit each connected tile only once.
  const pending = [destination];
  const seen = new Set(pending);
  for (const id of pending) {
    for (const from of incoming.get(id) ?? []) {
      if (seen.has(from)) continue;
      seen.add(from);
      const machine = machines.get(from);
      const recipe = machine && machineRecipe(world, machine);
      if (machine && recipe) {
        const issue = recipe.output === item ? issueAt(world, machine, recipe) : undefined;
        if (issue) return issue;
      } else {
        pending.push(from);
      }
    }
  }
}

export function diagnoseProduction(world: World, output: ItemType) {
  const matching = linksOf(world).producers.filter(producer => producer.recipe.output === output);
  const machines = new Map(world.machines.map(machine => [machine.id, machine]));
  let issue: ProductionIssue | undefined;
  let upstream: ProductionIssue | undefined;
  for (const { id, recipe } of matching) {
    const machine = machines.get(id);
    if (machine) issue = issueAt(world, machine, recipe);
    if (issue) break;
  }
  if (issue) {
    for (const { item } of issue.missing) {
      upstream = upstreamIssue(world, issue.machine.id, item, machines);
      if (upstream) break;
    }
  }
  return { installed: matching.length, issue, upstream };
}
