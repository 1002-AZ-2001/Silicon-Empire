import { GEOTHERMAL, PLANT_BUFFERS, POWER_PLANTS } from '@silicon-empire/game-data';
import type { ItemType, Purity } from '@silicon-empire/game-data';
import type { Inventory } from './inventory';
import type { Machine, World } from './world';

/** Units of `item` a power plant still takes as fuel: `fuelSets` sets of its fuels at most. */
export function fuelRoom(machine: Pick<Machine, 'type'>, stock: Inventory, item: ItemType): number {
  const need = POWER_PLANTS[machine.type]?.fuels[item] ?? 0;
  return need === 0 ? 0 : Math.max(0, need * PLANT_BUFFERS.fuelSets - (stock[item] ?? 0));
}

/**
 * Output of a geothermal plant: its purity's power, swinging up and down by `swingPercent` along a
 * triangle wave of `cycleTicks`, computed in whole kW so that it is the same on every engine.
 */
export function geothermalKw(purity: Purity, tick: number): number {
  const base = GEOTHERMAL.kw[purity];
  const phase = tick % GEOTHERMAL.cycleTicks;
  const half = GEOTHERMAL.cycleTicks / 2;
  // From -100 to +100 and back over a cycle.
  const wave = phase < half ? -100 + Math.floor(phase * 200 / half) : 100 - Math.floor((phase - half) * 200 / half);
  return Math.floor(base * (10_000 + GEOTHERMAL.swingPercent * wave) / 10_000);
}

/** kW a power plant gives this tick: while it burns, or a geothermal plant always. */
export function plantKw(world: Pick<World, 'burners' | 'tick'>, machine: Machine): number {
  if (machine.type === 'geothermal') return machine.purity ? geothermalKw(machine.purity, world.tick) : 0;
  const plant = POWER_PLANTS[machine.type];
  return plant && (world.burners?.[machine.id] ?? 0) > 0 ? plant.kw : 0;
}

/** Whether a building is a power plant whose output this module computes. */
export function isPlant(machine: Pick<Machine, 'type'>): boolean {
  return machine.type === 'geothermal' || POWER_PLANTS[machine.type] !== undefined;
}
