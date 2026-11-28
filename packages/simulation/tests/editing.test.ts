import { PURCHASE } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, demolitionRefund, step } from '../src';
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
