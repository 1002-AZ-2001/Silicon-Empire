import { DOCK_CAPACITY_FACTOR, MACHINES, PURCHASE, TRANSFER, UPGRADE_COSTS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, dockSpace, holdCapacity, leadTicksOf, portsOf, restockItem, step, upgradeUnlocked } from '../src';
import type { Command, World } from '../src';
import type { TechId } from '@silicon-empire/game-data';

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
    expect(checkIntegrity(world)).toBe(true);
    // Mk4 and Mk5 (v0.30.0) add an output on each end; the test lends the money they cost.
    let rich: World = { ...world, capitalCents: 10_000_000 };
    rich = run(rich, { kind: 'upgrade', id: 1 });
    rich = run(rich, { kind: 'upgrade', id: 1 });
    expect(portsOf(rich.machines[0]!).slice(3).map(port => [port.tile, port.side])).toEqual([[{ x: 32, y: 30 }, 1], [{ x: 30, y: 30 }, 3]]);
    expect(dockSpace(rich, 1)).toBe(base * DOCK_CAPACITY_FACTOR[5]);
    expect(applyCommand(rich, { kind: 'upgrade', id: 1 })).toEqual({ ok: false, reason: 'not-upgradable' });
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

describe('quai de réception v0.30.0', () => {
  it('ne passe en Mk4 et Mk5 qu’avec les licences Expansion internationale puis Semi-conducteurs', () => {
    const career = createWorld('career');
    const withTechs = (technologies: TechId[]) => ({ ...career.progress, career: { ...career.progress.career!, technologies } });
    expect(upgradeUnlocked(withTechs(['automation', 'robotics']), career.research, 'receiving', 4)).toBe(false);
    expect(upgradeUnlocked(withTechs(['automation', 'robotics', 'global']), career.research, 'receiving', 4)).toBe(true);
    expect(upgradeUnlocked(withTechs(['automation', 'robotics', 'global']), career.research, 'receiving', 5)).toBe(false);
    expect(upgradeUnlocked(withTechs(['automation', 'robotics', 'global', 'semiconductors']), career.research, 'receiving', 5)).toBe(true);
    expect(upgradeUnlocked(withTechs(['automation', 'robotics', 'global', 'semiconductors']), career.research, 'storage', 4)).toBe(false);
  });

  it('réserve une sortie à un composant et envoie le reste par les autres', () => {
    let world = run(dock(), { kind: 'upgrade', id: 1 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 31, y: 29, rotation: 0 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 30, y: 29, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 31, y: 28, rotation: 0 });
    world = run(world, { kind: 'build', type: 'storage', x: 30, y: 28, rotation: 0 });
    // Port 1 is the second output, at 30,30.
    world = run(world, { kind: 'set-output-filter', id: 1, port: 1, item: 'carton' });
    expect(world.machines[0]?.outputFilters).toEqual([null, 'carton']);
    world = run(world, { kind: 'purchase', id: 1, lines: [
      { item: 'copper-foil', supplier: 'express', lots: 1 }, { item: 'carton', supplier: 'express', lots: 1 },
    ] });
    world = ticks(world, 600);
    expect(world.stocks[4]).toEqual({ 'copper-foil': PURCHASE.lotSize });
    expect(world.stocks[5]).toEqual({ carton: PURCHASE.lotSize });
    expect(checkIntegrity(world)).toBe(true);
    expect(applyCommand(world, { kind: 'set-output-filter', id: 1, port: 2, item: 'carton' })).toEqual({ ok: false, reason: 'invalid-order' });
    world = run(world, { kind: 'set-output-filter', id: 1, port: 1, item: null });
    expect(world.machines[0]?.outputFilters).toBeUndefined();
  });

  it('raccourcit les livraisons lentes d’un quai amélioré et garde plusieurs lots en réassort', () => {
    let world = dock();
    const slow = leadTicksOf(world, 'economy');
    world = run(world, { kind: 'upgrade', id: 1 });
    expect(leadTicksOf(world, 'economy', world.machines[0])).toBe(Math.ceil(slow * 75 / 100));
    world = run(world, { kind: 'upgrade', id: 1 });
    expect(leadTicksOf(world, 'economy', world.machines[0])).toBe(Math.ceil(slow * 50 / 100));
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'carton', supplier: 'economy', lots: 1 }] });
    expect(world.deliveries[0]?.dueTick).toBe(world.tick + Math.ceil(slow * 50 / 100));
    expect(checkIntegrity(world)).toBe(true);

    // Mk3: six restocked items, and three lots of each kept.
    const six = ['carton', 'copper-foil', 'ceramic-powder', 'cpu-8c', 'ram-16g', 'psu-650'] as const;
    world = run(world, { kind: 'set-restock', id: 1, items: [...six], lots: 3 });
    expect(world.machines[0]).toMatchObject({ restock: six, restockLots: 3 });
    expect(restockItem(world, world.machines[0]!, { carton: PURCHASE.lotSize * 2 })).toBe('carton');
    expect(applyCommand(world, { kind: 'set-restock', id: 1, items: [...six, 'ssd-1t'] })).toEqual({ ok: false, reason: 'invalid-order' });
    expect(applyCommand(world, { kind: 'set-restock', id: 1, items: ['carton'], lots: 6 })).toEqual({ ok: false, reason: 'invalid-order' });
    expect(checkIntegrity(world)).toBe(true);
  });
});
