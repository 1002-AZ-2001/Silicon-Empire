import { BUYBACK_PERCENT, ITEMS, MACHINES, inputBatches } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, canReceive, checkIntegrity, createWorld, machineUnlocked, step } from '../src';
import type { Command, Progress, SmartRule, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(`${command.kind}: ${result.reason}`);
  return result.world;
}

function ticks(world: World, count: number): World {
  let current = world;
  for (let tick = 0; tick < count; tick++) {
    current = step(current);
    if (!checkIntegrity(current)) throw new Error(`Monde incohérent au tick ${current.tick}`);
  }
  return current;
}

const north = (x: number, y: number) => ({ x, y, rotation: 0 as const });

describe('tampons des machines', () => {
  it('garde quatre lots par entrée en Mk1, six en Mk2 et huit en Mk3', () => {
    expect([inputBatches(1), inputBatches(2), inputBatches(3)]).toEqual([4, 6, 8]);
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'kiln', ...north(10, 10) });
    const full = (count: number) => ({ ...world, stocks: { 1: { 'quartz-sand': count } } });
    // Two sand per batch.
    expect(canReceive(full(7), 1, 'quartz-sand')).toBe(true);
    expect(canReceive(full(8), 1, 'quartz-sand')).toBe(false);
    world = run(world, { kind: 'upgrade', id: 1 });
    expect(canReceive(full(11), 1, 'quartz-sand')).toBe(true);
    expect(canReceive(full(12), 1, 'quartz-sand')).toBe(false);
  });
});

/** A kiln holding six sand bought at the shop, beside an empty storage. */
function stockedKiln(withStorage = true): World {
  let world = run(createWorld('sandbox'), { kind: 'build', type: 'kiln', ...north(10, 10) });
  if (withStorage) world = run(world, { kind: 'build', type: 'storage', ...north(20, 20) });
  return { ...world, stocks: { 1: { 'quartz-sand': 6 } }, ledger: { ...world.ledger, purchased: { 'quartz-sand': 6 } } };
}

describe('retrait des objets d’une machine', () => {
  it('rapporte les objets dans un stockage du site qui a la place', () => {
    const world = run(stockedKiln(), { kind: 'take-out', id: 1, item: 'quartz-sand', count: 4, mode: 'recover' });
    expect(world.stocks).toEqual({ 1: { 'quartz-sand': 2 }, 2: { 'quartz-sand': 4 } });
    expect(world.capitalCents).toBe(stockedKiln().capitalCents);
    expect(checkIntegrity(world)).toBe(true);
    expect(applyCommand(stockedKiln(false), { kind: 'take-out', id: 1, item: 'quartz-sand', count: 1, mode: 'recover' }))
      .toEqual({ ok: false, reason: 'no-room' });
  });

  it('revend les objets achetés à 80 % du prix du catalogue', () => {
    const before = stockedKiln(false);
    const world = run(before, { kind: 'take-out', id: 1, item: 'quartz-sand', count: 6, mode: 'sell' });
    const price = ITEMS['quartz-sand'].unitCostCents ?? 0;
    expect(world.capitalCents).toBe(before.capitalCents + Math.floor(price * 6 * BUYBACK_PERCENT / 100));
    expect(world.stocks[1]).toBeUndefined();
    expect(world.ledger.refunded).toEqual({ 'quartz-sand': 6 });
    expect(checkIntegrity(world)).toBe(true);
    expect(applyCommand(before, { kind: 'take-out', id: 1, item: 'quartz-sand', count: 7, mode: 'sell' }))
      .toEqual({ ok: false, reason: 'nothing-to-take' });
  });

  it('refuse de revendre ce que l’entreprise n’a pas acheté', () => {
    const base = run(createWorld('sandbox'), { kind: 'build', type: 'kiln', ...north(10, 10) });
    // Sand dug by an extractor counts as produced, not bought.
    const dug = { ...base, stocks: { 1: { 'quartz-sand': 2 } }, ledger: { ...base.ledger, produced: { 'quartz-sand': 2 } } };
    expect(applyCommand(dug, { kind: 'take-out', id: 1, item: 'quartz-sand', count: 2, mode: 'sell' }))
      .toEqual({ ok: false, reason: 'not-refundable' });
  });
});

/**
 * Receiving dock (1) at 10,12 whose output feeds a smart splitter (2) at 11,11 facing north, with a storage
 * on its left (3), front (4) and right (5).
 */
function sorter(rules: readonly [SmartRule, SmartRule, SmartRule]): World {
  let world = ([
    { kind: 'build', type: 'receiving', x: 10, y: 12, rotation: 0 },
    { kind: 'build', type: 'smart-splitter', ...north(11, 11) },
    { kind: 'build', type: 'storage', ...north(10, 11) },
    { kind: 'build', type: 'storage', ...north(11, 10) },
    { kind: 'build', type: 'storage', ...north(12, 11) },
  ] satisfies Command[]).reduce(run, createWorld('sandbox'));
  world = run(world, { kind: 'set-rules', id: 2, rules });
  return run(world, { kind: 'purchase', id: 1, lines: [
    { item: 'copper-foil', supplier: 'express', lots: 1 }, { item: 'ceramic-powder', supplier: 'express', lots: 1 },
  ] });
}

describe('répartiteur intelligent', () => {
  it('envoie les objets listés à leur sortie et le reste devant', () => {
    const world = ticks(sorter([{ mode: 'items', items: ['copper-foil'] }, { mode: 'rest' }, { mode: 'none' }]), 600);
    expect(world.stocks[3]).toEqual({ 'copper-foil': 10 });
    expect(world.stocks[4]).toEqual({ 'ceramic-powder': 10 });
    expect(world.stocks[5]).toBeUndefined();
  });

  it('déborde vers la sortie de trop-plein quand la sortie prévue est pleine', () => {
    const start = sorter([{ mode: 'items', items: ['copper-foil'] }, { mode: 'none' }, { mode: 'overflow' }]);
    const room = MACHINES.storage.capacity - 3;
    const filled: World = {
      ...start,
      stocks: { ...start.stocks, 3: { 'copper-foil': room } },
      ledger: { ...start.ledger, purchased: { ...start.ledger.purchased, 'copper-foil': (start.ledger.purchased['copper-foil'] ?? 0) + room } },
    };
    const world = ticks(filled, 600);
    expect(world.stocks[3]).toEqual({ 'copper-foil': MACHINES.storage.capacity });
    // Copper beyond the left storage and every ceramic unit, which no output lists, overflow to the right.
    expect(world.stocks[5]).toEqual({ 'copper-foil': 7, 'ceramic-powder': 10 });
  });

  it('refuse des règles incohérentes et s’ouvre par la recherche en Classique', () => {
    const world = run(createWorld('sandbox'), { kind: 'build', type: 'smart-splitter', ...north(10, 10) });
    expect(applyCommand(world, { kind: 'set-rules', id: 1, rules: [
      { mode: 'items', items: ['copper-foil'] }, { mode: 'items', items: ['copper-foil'] }, { mode: 'any' },
    ] })).toEqual({ ok: false, reason: 'invalid-rules' });
    expect(applyCommand(world, { kind: 'set-rules', id: 1, rules: [{ mode: 'items' }, { mode: 'any' }, { mode: 'any' }] }))
      .toEqual({ ok: false, reason: 'invalid-rules' });
    // Back to the default rules: nothing stored.
    const reset = run(run(world, { kind: 'set-rules', id: 1, rules: [{ mode: 'rest' }, { mode: 'any' }, { mode: 'any' }] }),
      { kind: 'set-rules', id: 1, rules: [{ mode: 'any' }, { mode: 'any' }, { mode: 'any' }] });
    expect(reset.machines[0]?.rules).toBeUndefined();

    const classic = createWorld('progression');
    expect(machineUnlocked(classic, 'smart-splitter')).toBe(false);
    const progress: Progress = { ...classic.progress, completed: ['assembly-bench', 'quality-control', 'flow-control'] };
    const researched = { ...classic, progress, research: { ...classic.research, completed: ['smart-routing' as const] } };
    expect(machineUnlocked(researched, 'smart-splitter')).toBe(true);
    const career = createWorld('career');
    expect(machineUnlocked({ ...career, progress: { ...career.progress, career: { ...career.progress.career!, technologies: ['passives', 'automation'] } } }, 'smart-splitter')).toBe(true);
  });
});

describe('remplacement des convoyeurs', () => {
  it('pose un répartiteur à la place d’un convoyeur de la ligne, qui reste raccordée', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'receiving', x: 10, y: 20, rotation: 0 });
    world = run(world, { kind: 'build-line', tiles: [19, 18, 17, 16].map(y => north(11, y)) });
    world = run(world, { kind: 'build', type: 'storage', ...north(11, 15) });
    const capital = world.capitalCents;
    world = run(world, { kind: 'build', type: 'splitter', ...north(11, 17) });
    const conveyor = MACHINES.conveyor.costCents;
    expect(world.capitalCents).toBe(capital - MACHINES.splitter.costCents + Math.floor(conveyor * 50 / 100));
    expect(world.machines.filter(machine => machine.x === 11 && machine.y === 17).map(machine => machine.type)).toEqual(['splitter']);
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    world = ticks(world, 600);
    const storage = world.machines.find(machine => machine.type === 'storage')!;
    expect(world.stocks[storage.id]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
  });

  it('pose une machine sur plusieurs convoyeurs, mais pas sur une autre machine', () => {
    let world = run(createWorld('sandbox'), { kind: 'build-line', tiles: [10, 11, 12].map(x => ({ x, y: 10, rotation: 1 as const })) });
    world = run(world, { kind: 'build', type: 'kiln', ...north(10, 9) });
    expect(world.machines.map(machine => machine.type)).toEqual(['conveyor', 'kiln']);
    expect(applyCommand(world, { kind: 'build', type: 'storage', ...north(10, 10) })).toEqual({ ok: false, reason: 'occupied' });
    expect(checkIntegrity(world)).toBe(true);
  });
});
