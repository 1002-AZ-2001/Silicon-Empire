import { MILESTONES, UTILITY_LEVELS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, step } from '../src';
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

const north = (x: number, y: number) => ({ x, y, rotation: 0 as const });

/** Dock (1) at 30,30, its output at 31,30 facing north, and a router (2) set directly against it. */
function dockWith(type: 'splitter' | 'merger'): World {
  const world = run(createWorld('sandbox'), { kind: 'build', type: 'receiving', ...north(30, 30) });
  return run(world, { kind: 'build', type, ...north(31, 29) });
}

describe('routeurs collés aux machines', () => {
  it('le quai remplit directement un répartiteur sans convoyeur', () => {
    let world = dockWith('splitter');
    world = run(world, { kind: 'build', type: 'storage', ...north(31, 28) });
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    world = ticks(world, 60);
    // A whole lot (10 units) went through.
    expect(world.stocks[3]?.['copper-foil'] ?? 0).toBe(10);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('le quai remplit directement un fusionneur par l’arrière', () => {
    let world = dockWith('merger');
    world = run(world, { kind: 'build', type: 'storage', ...north(31, 28) });
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    world = ticks(world, 60);
    // A whole lot (10 units) went through.
    expect(world.stocks[3]?.['copper-foil'] ?? 0).toBe(10);
    expect(checkIntegrity(world)).toBe(true);
  });
});

describe('améliorations des répartiteurs et fusionneurs', () => {
  it('trie deux composants avec un répartiteur Mk2', () => {
    let world = run(dockWith('splitter'), { kind: 'upgrade', id: 2 });
    // Left and right outputs feed short conveyors up to their own storage; the front output a third one.
    world = run(world, { kind: 'build', type: 'conveyor', ...north(30, 29) });
    world = run(world, { kind: 'build', type: 'conveyor', ...north(32, 29) });
    world = run(world, { kind: 'build', type: 'storage', ...north(30, 28) });
    world = run(world, { kind: 'build', type: 'storage', ...north(32, 28) });
    world = run(world, { kind: 'build', type: 'storage', ...north(31, 28) });
    world = run(world, { kind: 'configure', id: 2, filter: { item: 'cpu-8c', output: 'left' } });
    world = run(world, { kind: 'configure', id: 2, filter: { item: 'ram-16g', output: 'right' }, slot: 1 });
    expect(applyCommand(world, { kind: 'configure', id: 2, filter: { item: 'ssd-1t', output: 'front' }, slot: 2 })).toEqual({ ok: false, reason: 'invalid-order' });
    expect(applyCommand(world, { kind: 'configure', id: 2, filter: { item: 'cpu-8c', output: 'front' }, slot: 1 })).toEqual({ ok: false, reason: 'invalid-order' });
    world = run(world, { kind: 'purchase', id: 1, lines: ['cpu-8c', 'ram-16g', 'ssd-1t'].map(item => ({ item: item as 'cpu-8c', supplier: 'express' as const, lots: 1 })) });
    world = ticks(world, 200);
    expect(Object.keys(world.stocks[5] ?? {})).toEqual(['cpu-8c']);
    expect(Object.keys(world.stocks[6] ?? {})).toEqual(['ram-16g']);
    expect(Object.keys(world.stocks[7] ?? {})).toEqual(['ssd-1t']);
    expect(checkIntegrity(world)).toBe(true);
    const forged = { ...world, machines: world.machines.map(machine => machine.id === 2 ? { ...machine, level: undefined } : machine) };
    expect(checkIntegrity(forged)).toBe(false);
  });

  it('ne donne une entrée prioritaire qu’à un fusionneur Mk2', () => {
    const world = dockWith('merger');
    expect(applyCommand(world, { kind: 'set-priority', id: 2, input: 'back' })).toEqual({ ok: false, reason: 'not-upgradable' });
    const upgraded = run(run(world, { kind: 'upgrade', id: 2 }), { kind: 'set-priority', id: 2, input: 'back' });
    expect(upgraded.machines[1]?.priority).toBe('back');
    expect(checkIntegrity(upgraded)).toBe(true);
    expect(run(upgraded, { kind: 'set-priority', id: 2, input: null }).machines[1]).not.toHaveProperty('priority');
  });
});

describe('laboratoire et Direction', () => {
  it('analyse deux fois plus vite avec un laboratoire Mk3', () => {
    const base = run(createWorld('sandbox'), { kind: 'build', type: 'lab', ...north(30, 30) });
    const analysing = (world: World): World => ({ ...world, research: { ...world.research, analysing: { id: 'dock-expansion', remaining: 1_000 } } });
    const plain = ticks(analysing(base), 20).research.analysing?.remaining ?? 0;
    const upgraded = ticks(analysing(run(run(base, { kind: 'upgrade', id: 1 }), { kind: 'upgrade', id: 1 })), 20).research.analysing?.remaining ?? 0;
    expect(1_000 - plain).toBe(20);
    expect(1_000 - upgraded).toBe(40);
  });

  it('ajoute 10 % à la récompense d’un jalon avec une Direction Mk2', () => {
    const milestone = 'assembly-bench';
    const world = run(createWorld('progression'), { kind: 'build', type: 'headquarters', ...north(30, 30) });
    const ready = (level: 2 | undefined): World => ({
      ...world,
      machines: world.machines.map(machine => ({ ...machine, ...(level ? { level } : {}) })),
      progress: { ...world.progress, active: milestone, delivered: { [milestone]: MILESTONES[milestone].cost } },
    });
    const plain = step(ready(undefined));
    const upgraded = step(ready(2));
    const bonus = Math.floor(MILESTONES[milestone].rewardCents * UTILITY_LEVELS[2].rewardPercent / 100);
    expect(upgraded.capitalCents - plain.capitalCents).toBe(bonus);
    expect(upgraded.progress.rewardBonusCents).toBe(bonus);
  });
});

describe('statistiques', () => {
  it('compte les dépenses nettes des remboursements et les unités produites', async () => {
    const { companyAccounts, unitsMade, powerTotals } = await import('../src');
    const world = createWorld('sandbox');
    expect(companyAccounts(world)).toEqual({ earnedCents: 0, spentCents: 0 });
    const built = run(world, { kind: 'build', type: 'storage', ...north(30, 30) });
    expect(companyAccounts(built).spentCents).toBe(60_000);
    expect(companyAccounts(run(built, { kind: 'demolish', id: 1 })).spentCents).toBe(30_000);
    expect(unitsMade(built)).toBe(0);
    expect(powerTotals(built)).toEqual({ demandKw: 0, supplyKw: 0 });
  });
});
