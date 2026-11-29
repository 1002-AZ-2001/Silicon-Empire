import {
  CLOCK, EXTRACTION, ITEM_TYPES, LEVELS, ORES, POWER_USE_KW, PRODUCT_MODELS, clockPowerPercent, isComponentMachine, isRecipeMachine, recipesOf,
  perMinute, recipeOf,
} from '@silicon-empire/game-data';
import type { ComponentMachine, ItemType, MachineLevel, MachineType, ProductModel, Recipe } from '@silicon-empire/game-data';
import { chipsOf, eraOf, machineRecipe, modelUnlocked, orderableItems, unlockedMachines } from './progress';
import { alternateUnlocked, rejectionEvery } from './research';
import { batchTicks } from './staff';
import type { World } from './world';

/** A machine and the recipe it would run to make an item. */
export interface Producer {
  readonly type: MachineType;
  readonly model?: ProductModel;
  readonly alternate: boolean;
  readonly recipe: Recipe;
  /** Recipe machines: the recipe to choose. */
  readonly recipeId?: string;
}

/** One line of a plan: machines of one kind making one item. */
export interface PlanStep extends Producer {
  readonly item: ItemType;
  /** Units the plan needs per minute. */
  readonly perMinute: number;
  /** Machines needed at 100 %, as a fraction. */
  readonly exact: number;
  /** Whole machines to build, and the clock speed that makes them match the need. */
  readonly count: number;
  readonly clock: number;
  readonly powerKw: number;
}

export interface PlanPurchase {
  readonly item: ItemType;
  readonly perMinute: number;
  /** False when nothing sells the item nor makes it here: the plan cannot be built as it is. */
  readonly available: boolean;
}

export interface Plan {
  readonly steps: readonly PlanStep[];
  readonly purchases: readonly PlanPurchase[];
  readonly powerKw: number;
}

export interface PlanOptions {
  /** Component machines that run their alternative recipe, when it is unlocked. */
  readonly alternates?: readonly ComponentMachine[];
  /** Items that can be bought but are made in-house instead. */
  readonly make?: readonly ItemType[];
  readonly level?: MachineLevel;
}

/** Recipes the company can run, by item made: extractors on normal deposits, component machines and PC lines. */
export function producersOf(world: World, options: PlanOptions = {}): ReadonlyMap<ItemType, Producer> {
  const unlocked = unlockedMachines(world.progress);
  const era = eraOf(world.progress);
  const chips = chipsOf(world.progress);
  const producers = new Map<ItemType, Producer>();
  const add = (producer: Producer) => {
    if (!producers.has(producer.recipe.output)) producers.set(producer.recipe.output, producer);
  };
  for (const type of unlocked) {
    if (type === 'extractor') {
      for (const ore of ORES) add({ type, alternate: false, recipe: { inputs: {}, output: ore, ticks: EXTRACTION.ticks } });
    } else if (isComponentMachine(type)) {
      const alternate = (options.alternates ?? []).includes(type) && alternateUnlocked(world.progress, world.research, type);
      const recipe = recipeOf(type, undefined, null, era, chips, undefined, alternate);
      if (recipe) add({ type, alternate, recipe });
    } else if (isRecipeMachine(type)) {
      // Every recipe of a recipe machine, each one a way to make its output.
      for (const [recipeId, recipe] of Object.entries(recipesOf(type))) add({ type, alternate: false, recipe, recipeId });
    } else {
      for (const model of PRODUCT_MODELS) {
        if (!modelUnlocked(world.progress, model) || (model === 'custom' && !world.design)) continue;
        const recipe = recipeOf(type, model, world.design, era, chips);
        if (recipe) add({ type, model, alternate: false, recipe });
      }
    }
  }
  return producers;
}

/** Batches per good unit: more than one when the recipe rejects a unit every `every` batches. */
function batchesPerGood(world: World, recipe: Recipe): number {
  const every = rejectionEvery(world.progress, world.research, recipe);
  return every ? every / (every - 1) : 1;
}

/** kW of one machine at a level and clock speed, as `powerUse` counts it. */
function machineKw(type: MachineType, level: MachineLevel, clock: number): number {
  return Math.ceil((POWER_USE_KW[type] ?? 0) * LEVELS[level].powerPercent * clockPowerPercent(clock) / 10_000);
}

/**
 * Machines, clock speeds, purchases and power to make `rate` units of `item` per minute. Items with a
 * producer are made unless they can be bought and are not listed in `make`; the target is always made.
 */
export function planProduction(world: World, item: ItemType, rate: number, options: PlanOptions = {}): Plan {
  const producers = producersOf(world, options);
  const orderable = orderableItems(world.progress, world.research);
  const make = new Set(options.make ?? []);
  const level = options.level ?? 1;
  const needs = new Map<ItemType, number>();
  const bought = new Map<ItemType, number>();
  const visit = (current: ItemType, amount: number, depth: number) => {
    const producer = producers.get(current);
    const madeHere = producer !== undefined && (current === item || !orderable.has(current) || make.has(current)) && depth < 12;
    if (!madeHere) {
      bought.set(current, (bought.get(current) ?? 0) + amount);
      return;
    }
    needs.set(current, (needs.get(current) ?? 0) + amount);
    // A quality check rejects one unit every `every` batches: more batches, so more inputs, make the good units.
    const batches = amount * batchesPerGood(world, producer.recipe);
    for (const [input, count] of Object.entries(producer.recipe.inputs) as [ItemType, number][]) visit(input, batches * count, depth + 1);
  };
  if (rate > 0) visit(item, rate, 0);

  const steps = [...needs].map(([made, need]): PlanStep => {
    const producer = producers.get(made)!;
    const ticks = Math.ceil(producer.recipe.ticks / LEVELS[level].speed);
    const exact = need * batchesPerGood(world, producer.recipe) / perMinute(1, ticks);
    const count = Math.max(1, Math.ceil(exact - 1e-9));
    const clock = Math.min(CLOCK.base, Math.max(CLOCK.min, Math.ceil(exact / count * 100 - 1e-9)));
    return { ...producer, item: made, perMinute: need, exact, count, clock, powerKw: count * machineKw(producer.type, level, clock) };
  });
  const purchases = ITEM_TYPES.filter(candidate => bought.has(candidate)).map(candidate => ({
    item: candidate, perMinute: bought.get(candidate)!, available: orderable.has(candidate),
  }));
  return { steps, purchases, powerKw: steps.reduce((total, step) => total + step.powerKw, 0) };
}

export interface BalanceRow {
  readonly item: ItemType;
  /** Units per minute at the machines' nominal speed: level, clock speed and deposit purity. */
  readonly produced: number;
  readonly consumed: number;
}

/** Nominal output of a machine per minute, or null without a recipe. */
export function nominalRate(world: World, machine: World['machines'][number]): number | null {
  const recipe = machineRecipe(world, machine);
  return recipe ? perMinute(1, batchTicks(recipe, machine)) : null;
}

/** What the machines of a layout make and use per minute at their nominal speed, item by item. */
export function factoryBalance(world: World): BalanceRow[] {
  const produced = new Map<ItemType, number>();
  const consumed = new Map<ItemType, number>();
  for (const machine of world.machines) {
    const recipe = machineRecipe(world, machine);
    if (!recipe) continue;
    const rate = perMinute(1, batchTicks(recipe, machine));
    produced.set(recipe.output, (produced.get(recipe.output) ?? 0) + rate);
    for (const [input, count] of Object.entries(recipe.inputs) as [ItemType, number][]) {
      consumed.set(input, (consumed.get(input) ?? 0) + rate * count);
    }
  }
  return ITEM_TYPES.filter(item => produced.has(item) || consumed.has(item))
    .map(item => ({ item, produced: produced.get(item) ?? 0, consumed: consumed.get(item) ?? 0 }));
}
