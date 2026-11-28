import { DOCK_CAPACITY_FACTOR, MACHINES, PURCHASE, TRANSFER, UPGRADE_COSTS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, dockSpace, holdCapacity, portsOf, step } from '../src';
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

/** Sandbox with a receiving dock (id 1) at 30,30 facing north. */
function dock(): World {
  return run(createWorld('sandbox'), { kind: 'build', type: 'receiving', x: 30, y: 30, rotation: 0 });
}

describe('quais améliorables', () => {
  it('ajoute un port et double la place à chaque niveau, au prix prévu', () => {
    let world = dock();
    const base = MACHINES.receiving.capacity;
    expect(portsOf(world.machines[0]!).length).toBe(1);
    expect(dockSpace(world, 1)).toBe(base);
    const before = world.capitalCents;
    world = run(world, { kind: 'upgrade', id: 1 });
    expect(before - world.capitalCents).toBe(UPGRADE_COSTS.receiving?.[2]);
    expect(portsOf(world.machines[0]!).map(port => port.tile)).toEqual([{ x: 31, y: 30 }, { x: 30, y: 30 }]);
    expect(dockSpace(world, 1)).toBe(base * DOCK_CAPACITY_FACTOR[2]);
    world = run(world, { kind: 'upgrade', id: 1 });
    expect(portsOf(world.machines[0]!).length).toBe(3);
    expect(dockSpace(world, 1)).toBe(base * DOCK_CAPACITY_FACTOR[3]);
    expect(applyCommand(world, { kind: 'upgrade', id: 1 })).toEqual({ ok: false, reason: 'not-upgradable' });
    expect(checkIntegrity(world)).toBe(true);
  });

  it('envoie le stock d’un quai Mk2 sur ses deux sorties', () => {
    let world = run(dock(), { kind: 'upgrade', id: 1 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 31, y: 29, rotation: 0 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 30, y: 29, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 31, y: 28, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 30, y: 28, rotation: 0 });
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 2 }] });
    world = ticks(world, 200);
    expect(world.stocks[4]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
    expect(world.stocks[5]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('accepte plus de lots dans un quai amélioré et contrôle sa capacité', () => {
    const lots = MACHINES.receiving.capacity / PURCHASE.lotSize;
    let world = dock();
    expect(applyCommand(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: lots + 1 }] }))
      .toEqual({ ok: false, reason: 'dock-full' });
    world = run(run(world, { kind: 'upgrade', id: 1 }), { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: lots + 1 }] });
    world = step(world);
    expect(checkIntegrity(world)).toBe(true);
    // Back to Mk1, the same stock no longer fits.
    expect(checkIntegrity({ ...world, machines: world.machines.map(machine => ({ ...machine, level: undefined })) })).toBe(false);
  });

  it('rassemble deux fois plus d’unités dans un quai d’expédition Mk2 relié', () => {
    const shipping = { type: 'shipping' as const, level: 2 as const, route: { to: 'china' as const, dockId: 4, mode: 'air' as const } };
    const world = createWorld('sandbox');
    expect(holdCapacity(world.progress, world.research, shipping)).toBe(TRANSFER.dockCapacity * DOCK_CAPACITY_FACTOR[2]);
    // Storage and warehouses grow like the docks; production machines keep their capacity.
    expect(holdCapacity(world.progress, world.research, { type: 'storage', level: 2 })).toBe(MACHINES.storage.capacity * DOCK_CAPACITY_FACTOR[2]);
    expect(holdCapacity(world.progress, world.research, { type: 'warehouse', level: 3 })).toBe(MACHINES.warehouse.capacity * DOCK_CAPACITY_FACTOR[3]);
    expect(holdCapacity(world.progress, world.research, { type: 'assembler', level: 2 })).toBe(MACHINES.assembler.capacity);
  });

  it('demande la recherche du grand quai en mode classique', () => {
    const classic = run(createWorld('progression'), { kind: 'build', type: 'receiving', x: 30, y: 30, rotation: 0 });
    expect(applyCommand(classic, { kind: 'upgrade', id: 1 })).toEqual({ ok: false, reason: 'not-upgradable' });
  });
});
