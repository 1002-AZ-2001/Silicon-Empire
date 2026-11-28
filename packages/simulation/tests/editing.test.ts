import { MACHINES, PURCHASE } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, demolitionRefund, lineCost, step } from '../src';
import type { Command, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

describe('sélection multiple', () => {
  it('démolit plusieurs équipements d’un coup et rembourse chacun', () => {
    let world = ([
      { kind: 'build', type: 'storage', x: 10, y: 10, rotation: 0 },
      { kind: 'build', type: 'storage', x: 12, y: 10, rotation: 0 },
      { kind: 'build', type: 'conveyor', x: 14, y: 10, rotation: 1 },
    ] satisfies Command[]).reduce(run, createWorld());
    const refund = world.machines.filter(machine => machine.id !== 2).reduce((total, machine) => total + demolitionRefund(machine), 0);
    const before = world.capitalCents;
    world = run(world, { kind: 'demolish-many', ids: [1, 3] });
    expect(world.machines.map(machine => machine.id)).toEqual([2]);
    expect(world.capitalCents).toBe(before + refund);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('ne démolit rien si un des équipements attend une livraison', () => {
    let world = run(createWorld(), { kind: 'build', type: 'receiving', x: 10, y: 10, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 20, y: 10, rotation: 0 });
    world = run(world, { kind: 'order', id: 1, item: 'cpu-8c', supplier: 'economy' });
    expect(applyCommand(world, { kind: 'demolish-many', ids: [2, 1] })).toEqual({ ok: false, reason: 'deliveries-pending' });
    expect(applyCommand(world, { kind: 'demolish-many', ids: [] })).toEqual({ ok: false, reason: 'missing-machine' });
    expect(applyCommand(world, { kind: 'demolish-many', ids: [2, 2] })).toEqual({ ok: false, reason: 'missing-machine' });
  });
});

describe('déplacement', () => {
  it('déplace gratuitement un quai avec son stock et son orientation', () => {
    let world = run(createWorld(), { kind: 'build', type: 'receiving', x: 10, y: 10, rotation: 0 });
    world = run(world, { kind: 'order', id: 1, item: 'cpu-8c' });
    const before = world.capitalCents;
    world = run(world, { kind: 'move', id: 1, x: 30, y: 30, rotation: 2 });
    expect(world.machines[0]).toMatchObject({ id: 1, x: 30, y: 30, rotation: 2 });
    expect(world.stocks[1]).toEqual({ 'cpu-8c': PURCHASE.lotSize });
    expect(world.capitalCents).toBe(before);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('refuse une place occupée, hors terrain ou une machine en plein lot', () => {
    let world = ([
      { kind: 'build', type: 'storage', x: 10, y: 10, rotation: 0 },
      { kind: 'build', type: 'storage', x: 20, y: 20, rotation: 0 },
    ] satisfies Command[]).reduce(run, createWorld());
    expect(applyCommand(world, { kind: 'move', id: 1, x: 20, y: 20, rotation: 0 })).toEqual({ ok: false, reason: 'occupied' });
    expect(applyCommand(world, { kind: 'move', id: 1, x: 100, y: 100, rotation: 0 })).toEqual({ ok: false, reason: 'not-owned' });
    expect(applyCommand(world, { kind: 'move', id: 1, x: -1, y: 0, rotation: 0 })).toEqual({ ok: false, reason: 'out-of-bounds' });
    expect(applyCommand(world, { kind: 'move', id: 9, x: 30, y: 30, rotation: 0 })).toEqual({ ok: false, reason: 'missing-machine' });
    // Overlapping its own old place is allowed.
    world = run(world, { kind: 'move', id: 1, x: 11, y: 10, rotation: 0 });
    expect(world.machines[0]).toMatchObject({ x: 11, y: 10 });
    const busy = { ...world, production: { 1: { batch: { item: 'pc-office' as const, remaining: 10 }, output: {} } } };
    expect(applyCommand(busy, { kind: 'move', id: 1, x: 30, y: 30, rotation: 0 })).toEqual({ ok: false, reason: 'production-busy' });
    expect(checkIntegrity(step(world))).toBe(true);
  });
});

describe('raccordement des convoyeurs', () => {
  const east = (x: number, y: number) => ({ x, y, rotation: 1 as const });
  const south = (x: number, y: number) => ({ x, y, rotation: 2 as const });

  it('fait tourner un convoyeur du même niveau sans frais et ne paie que les nouvelles tuiles', () => {
    let world = run(createWorld('sandbox'), { kind: 'build-line', tiles: [east(10, 10), east(11, 10), east(12, 10)] });
    const tiles = [south(12, 10), south(12, 11), south(12, 12)];
    expect(lineCost(world, tiles)).toBe(2 * MACHINES.conveyor.costCents);
    const before = world.capitalCents;
    world = run(world, { kind: 'build-line', tiles });
    expect(before - world.capitalCents).toBe(2 * MACHINES.conveyor.costCents);
    expect(world.machines.map(({ id, x, y, rotation }) => ({ id, x, y, rotation }))).toEqual([
      { id: 1, x: 10, y: 10, rotation: 1 }, { id: 2, x: 11, y: 10, rotation: 1 }, { id: 3, x: 12, y: 10, rotation: 2 },
      { id: 4, x: 12, y: 11, rotation: 2 }, { id: 5, x: 12, y: 12, rotation: 2 },
    ]);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('remplace un autre niveau sur place en gardant les unités transportées', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'receiving', x: 30, y: 30, rotation: 0 });
    world = run(world, { kind: 'build-line', tiles: [29, 28, 27, 26].map(y => ({ x: 31, y, rotation: 0 as const })) });
    world = run(world, { kind: 'build', type: 'storage', x: 31, y: 25, rotation: 0 });
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    for (let tick = 0; tick < 30; tick++) world = step(world);
    const carried = world.belts[2];
    expect(carried?.length ?? 0).toBeGreaterThan(0);
    const tiles = [{ x: 31, y: 29, rotation: 0 as const }, { x: 31, y: 28, rotation: 0 as const }];
    const price = 2 * (MACHINES['conveyor-fast'].costCents - demolitionRefund(world.machines[1]!));
    expect(lineCost(world, tiles, 'conveyor-fast')).toBe(price);
    const before = world.capitalCents;
    world = run(world, { kind: 'build-line', tiles, type: 'conveyor-fast' });
    expect(before - world.capitalCents).toBe(price);
    expect(world.machines.filter(machine => machine.type === 'conveyor-fast').map(machine => machine.id)).toEqual([2, 3]);
    expect(world.belts[2]).toBe(carried);
    expect(checkIntegrity(world)).toBe(true);
    for (let tick = 0; tick < 400; tick++) world = step(world);
    expect(world.stocks[6]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('refuse toujours un mur ou une machine sur le tracé', () => {
    let world = run(createWorld('sandbox'), { kind: 'build-line', tiles: [east(10, 10), east(11, 10)] });
    expect(applyCommand(world, { kind: 'build-line', tiles: [east(10, 10)], type: 'wall' })).toEqual({ ok: false, reason: 'occupied' });
    world = run(world, { kind: 'build', type: 'storage', x: 12, y: 11, rotation: 0 });
    expect(applyCommand(world, { kind: 'build-line', tiles: [south(12, 10), south(12, 11)] })).toEqual({ ok: false, reason: 'occupied' });
  });
});
