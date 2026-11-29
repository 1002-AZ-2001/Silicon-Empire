import { ITEM_TYPES } from '@silicon-empire/game-data';
import type { ItemType, Recipe } from '@silicon-empire/game-data';
import { linksOf, productionStatus } from './logistics';
import type { ProductionStatus } from './logistics';
import { powerRatio } from './power';
import { machineRecipe } from './progress';
import { ROUTER_SIDES } from './world';
import type { Machine, World } from './world';

/**
 * Production diagnosis (from the v0.27.0 planner): the first machine making an item that is not working,
 * and the machine upstream that fails to feed it, following conveyors, machine outputs and splitter filters.
 */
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
