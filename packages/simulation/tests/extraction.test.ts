import { EXTRACTION, PLOTS, PLOT_BUDGET_CENTS, SUPPLIERS, WORKSHOP } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, leadTicksOf, monthlyPowerBill, parcelPrice, step } from '../src';
import type { Command, World } from '../src';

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

describe('terrains au départ', () => {
  it('paie le terrain choisi sur le budget de départ et en possède les parcelles', () => {
    const workshop = createWorld('progression', { plot: 'workshop' });
    expect(workshop.capitalCents).toBe(WORKSHOP.initialCapitalCents);
    const park = createWorld('progression', { plot: 'park' });
    expect(park.capitalCents).toBe(WORKSHOP.initialCapitalCents + PLOT_BUDGET_CENTS - PLOTS.park.priceCents);
    expect(park.parcels).toEqual(PLOTS.park.parcels);
    expect(parcelPrice(park)).toBe(parcelPrice(createWorld('progression')));
    expect(checkIntegrity(park)).toBe(true);
    expect(checkIntegrity({ ...park, capitalCents: park.capitalCents + 1 })).toBe(false);
  });

  it('applique les atouts : autoroute pour les livraisons lentes, rivière pour la facture', () => {
    expect(leadTicksOf(createWorld('sandbox', { plot: 'north' }), 'economy')).toBe(Math.ceil(SUPPLIERS.economy.leadTicks * 0.75));
    let quay = createWorld('sandbox', { plot: 'quay', utilities: true });
    let plain = createWorld('sandbox', { plot: 'workshop', utilities: true });
    const plant = (world: World) => [
      { kind: 'build', type: 'grid-connection', x: 10, y: 10, rotation: 0 },
      { kind: 'build', type: 'assembler', x: 13, y: 10, rotation: 0 },
      { kind: 'lay-cable', tiles: [10, 11, 12, 13, 14].map(x => ({ x, y: 11 })) },
    ].reduce((current, command) => run(current, command as Command), world);
    quay = plant(quay);
    plain = plant(plain);
    expect(monthlyPowerBill(quay)).toBe(Math.ceil(monthlyPowerBill(plain) * 0.75));
  });
});

describe('extraction', () => {
  it('pose un extracteur sur un gisement seulement, et en tire le minerai au rythme de sa pureté', () => {
    let world = createWorld('sandbox', { plot: 'quarry' });
    expect(applyCommand(world, { kind: 'build', type: 'extractor', x: 20, y: 20, rotation: 0 })).toEqual({ ok: false, reason: 'no-deposit' });
    world = run(world, { kind: 'build', type: 'extractor', x: 6, y: 6, rotation: 0 });
    expect(world.machines[0]).toMatchObject({ ore: 'quartz-sand', purity: 'rich' });
    world = ticks(world, EXTRACTION.ticks + 2);
    // A rich deposit digs twice as fast: two units ready after one normal cycle.
    const made = (world.production[1]?.output['quartz-sand'] ?? 0) + (world.ledger.produced['quartz-sand'] ?? 0);
    expect(made).toBeGreaterThanOrEqual(2);
    expect(checkIntegrity(world)).toBe(true);
    const forged = { ...world, machines: world.machines.map(machine => ({ ...machine, purity: 'poor' as const })) };
    expect(checkIntegrity(forged)).toBe(false);
  });

  it('raffine le minerai en matière première', () => {
    let world = createWorld('sandbox', { plot: 'quarry' });
    world = run(world, { kind: 'build', type: 'extractor', x: 6, y: 6, rotation: 0 });
    // Output at 6,6 facing north: a kiln just above, its input at its south-west tile.
    world = run(world, { kind: 'build', type: 'conveyor', x: 6, y: 5, rotation: 0 });
    world = run(world, { kind: 'build', type: 'kiln', x: 6, y: 3, rotation: 0 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 7, y: 2, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 7, y: 1, rotation: 0 });
    world = ticks(world, 1_200);
    expect(world.stocks[5]?.['ceramic-powder'] ?? 0).toBeGreaterThan(0);
    expect(checkIntegrity(world)).toBe(true);
  });
});
