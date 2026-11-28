import { CALENDAR, ENERGY, STORAGE_UNITS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { HOURS_PER_TICK, applyCommand, checkIntegrity, createWorld, powerOf, solarPercent, step } from '../src';
import type { Command, Tile, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

function ticks(world: World, count: number): World {
  let current = world;
  for (let tick = 0; tick < count; tick++) current = step(current);
  return current;
}

const row = (y: number, from: number, to: number): Tile[] => Array.from({ length: to - from + 1 }, (_, index) => ({ x: from + index, y }));
const noon = (month: number) => month * CALENDAR.monthTicks + ENERGY.dayTicks / 2;

/** Sandbox with utilities: a solar panel (1), a battery (2) and an assembler (3), all on one cable. */
function solarPlant(): World {
  let world = createWorld('sandbox', { utilities: true });
  world = run(world, { kind: 'build', type: 'solar-panel', x: 10, y: 10, rotation: 0 });
  world = run(world, { kind: 'build', type: 'battery', x: 13, y: 10, rotation: 0 });
  world = run(world, { kind: 'build', type: 'assembler', x: 15, y: 10, rotation: 0 });
  return run(world, { kind: 'lay-cable', tiles: row(12, 10, 18) });
}

describe('soleil', () => {
  it('ne produit rien la nuit, le plus à midi en été et environ un quart en hiver', () => {
    expect(solarPercent(5 * CALENDAR.monthTicks)).toBe(0);
    expect(solarPercent(noon(5))).toBe(ENERGY.weatherPercent);
    expect(solarPercent(noon(11))).toBe(Math.round(ENERGY.weatherPercent * ENERGY.winterPercent / 100));
  });
});

describe('batteries et onduleurs', () => {
  it('stocke le surplus du soleil puis le rend la nuit', () => {
    let world = { ...solarPlant(), tick: noon(5) - 1 };
    world = ticks(world, 10);
    const stored = world.energy.charges[2] ?? 0;
    expect(stored).toBeGreaterThan(0);
    expect(checkIntegrity(world)).toBe(true);
    // At night the battery feeds the assembler's 10 kW.
    const night = { ...world, tick: 6 * CALENDAR.monthTicks + 10 };
    const network = powerOf(night).networks[0];
    expect(network?.solarKw).toBe(0);
    expect(network?.dischargeKw.get(2)).toBe(10);
    expect(network?.ratio).toBe(1);
    expect(step(night).energy.charges[2]).toBe(stored - Math.round(10 * HOURS_PER_TICK * 1000));
  });

  it('ne fait intervenir l’onduleur que pendant une coupure du réseau', () => {
    let world = createWorld('sandbox', { utilities: true });
    world = run(world, { kind: 'build', type: 'grid-connection', x: 10, y: 10, rotation: 0 });
    world = run(world, { kind: 'build', type: 'ups', x: 13, y: 10, rotation: 0 });
    world = run(world, { kind: 'build', type: 'assembler', x: 15, y: 10, rotation: 0 });
    world = run(world, { kind: 'lay-cable', tiles: row(11, 10, 18) });
    const charged = { ...world, energy: { ...world.energy, charges: { 2: (STORAGE_UNITS.ups?.capacityKwh ?? 0) * 1000 } } };
    expect(powerOf(charged).networks[0]?.dischargeKw.size).toBe(0);
    const cut = { ...charged, utilities: { ...charged.utilities, cut: true } };
    expect(powerOf(cut).networks[0]?.dischargeKw.get(2)).toBe(10);
    expect(powerOf(cut).networks[0]?.ratio).toBe(1);
  });
});

describe('disjoncteur', () => {
  it('saute après trois secondes au-dessus de 120 % et coupe tout le terrain', () => {
    let world = createWorld('sandbox', { utilities: true });
    world = run(world, { kind: 'build', type: 'generator', x: 10, y: 10, rotation: 0 });
    for (const x of [13, 15, 17, 19, 21, 23, 25]) world = run(world, { kind: 'build', type: 'assembler', x, y: 10, rotation: 0 });
    world = run(world, { kind: 'lay-cable', tiles: row(12, 10, 27) });
    // 7 assemblers draw 70 kW from a 60 kW generator: 117 %, under the limit.
    expect(ticks(world, ENERGY.breaker.tripTicks + 5).energy.trippedUntil).toBe(0);
    world = run(world, { kind: 'build', type: 'assembler', x: 27, y: 10, rotation: 0 });
    const tripped = ticks(world, ENERGY.breaker.tripTicks + 1);
    expect(tripped.energy.trippedUntil).toBeGreaterThan(tripped.tick);
    expect(powerOf(tripped).networks.every(network => network.ratio === 0)).toBe(true);
    expect(checkIntegrity(tripped)).toBe(true);
    const reset = ticks(tripped, ENERGY.breaker.resetTicks);
    expect(reset.energy.trippedUntil).toBeLessThanOrEqual(reset.tick);
  });
});
