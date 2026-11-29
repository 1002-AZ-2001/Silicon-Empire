import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, diagnoseProduction, planProduction, powerUse, step } from '../src';
import type { Command, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

function advance(world: World, ticks: number): World {
  for (let tick = 0; tick < ticks; tick++) world = step(world);
  return world;
}

describe('cadences, recettes et diagnostic de production', () => {
  it('applique la cadence suivante sans raccourcir le lot déjà consommé', () => {
    const built = ([
      { kind: 'build', type: 'capacitor-press', x: 10, y: 10, rotation: 0 },
      { kind: 'build', type: 'grid-connection', x: 8, y: 10, rotation: 0 },
      { kind: 'lay-cable', tiles: [{ x: 9, y: 10 }] },
      { kind: 'set-clock', id: 1, clock: 50 },
      { kind: 'set-recipe', id: 1, alternate: true },
      { kind: 'set-modules', id: 1, modules: 1 },
    ] satisfies Command[]).reduce(run, createWorld('sandbox', { utilities: true }));
    const materials = { 'ceramic-powder': 2, 'copper-foil': 4 };
    const stocked = { ...built, stocks: { 1: materials }, ledger: { ...built.ledger, purchased: materials } };
    // (50 / 100) ^ 1.5 of 12 kW, rounded up.
    expect(powerUse(stocked.machines[0]!)).toBe(5);
    const started = step(stocked);
    expect(started.production[1]?.batch).toMatchObject({ remaining: 600, duration: 600 });
    expect(started.finished).toBeUndefined();
    expect(applyCommand(started, { kind: 'set-recipe', id: 1, alternate: false })).toEqual({ ok: false, reason: 'production-busy' });

    const faster = run(started, { kind: 'set-clock', id: 1, clock: 150 });
    expect(powerUse(faster.machines[0]!)).toBe(23);
    expect(faster.production).toBe(started.production);
    expect(checkIntegrity(faster)).toBe(true);
    const next = advance(faster, 600);
    expect(next.production[1]?.batch).toMatchObject({ remaining: 200, duration: 200 });
    expect(next.finished).toEqual({ 'capacitor-reel': 1 });
    expect(next.ledger.consumed).toEqual(materials);
    const done = advance(next, 200);
    expect(done.finished).toEqual({ 'capacitor-reel': 2 });
    expect(checkIntegrity(done)).toBe(true);
  });

  it('refuse de changer de recette si le stock ne rentre plus dans la nouvelle', () => {
    const built = run(createWorld(), { kind: 'build', type: 'capacitor-press', x: 10, y: 10, rotation: 0 });
    const stocked = { ...built, stocks: { 1: { 'ceramic-powder': 3 } } };
    expect(applyCommand(stocked, { kind: 'set-recipe', id: 1, alternate: true })).toEqual({
      ok: false, reason: 'incompatible-inputs',
    });
  });

  it('estime machines et entrées d’une recette alternative, et compte les rebuts du contrôle', () => {
    const plan = planProduction(createWorld(), 'capacitor-reel', 6, { alternates: ['capacitor-press'], level: 1 });
    expect(plan.steps).toMatchObject([{ type: 'capacitor-press', alternate: true, exact: 1.5, count: 2, clock: 75 }]);
    expect(plan.purchases.map(line => [line.item, line.perMinute])).toEqual([['ceramic-powder', 6], ['copper-foil', 12]]);
    // One professional PC in eight is rejected: 2.625 good units a minute take three batches.
    const tested = planProduction(createWorld(), 'pc-professional-tested', 2.625);
    expect(tested.steps[0]).toMatchObject({ type: 'tester', count: 1, clock: 100 });
    expect(tested.purchases.find(line => line.item === 'pc-professional')).toBeUndefined();
    expect(tested.steps.find(step => step.item === 'pc-professional')?.perMinute).toBe(3);
  });

  it('remonte le manque de pièces vers la machine reliée, en suivant les filtres du répartiteur', () => {
    const world = ([
      { kind: 'build', type: 'assembler', x: 10, y: 14, rotation: 0 },
      { kind: 'build', type: 'splitter', x: 11, y: 13, rotation: 0 },
      { kind: 'build', type: 'conveyor', x: 11, y: 12, rotation: 0 },
      { kind: 'build', type: 'tester', x: 11, y: 11, rotation: 0 },
    ] satisfies Command[]).reduce(run, createWorld());
    const item = 'pc-office-tested';
    expect(diagnoseProduction(world, item)).toMatchObject({
      installed: 1,
      issue: { machine: { id: 4 }, reason: 'starved', missing: [{ item: 'pc-office', count: 1 }] },
      upstream: { machine: { id: 1 }, reason: 'starved' },
    });
    const filtered = run(world, { kind: 'configure', id: 2, filter: { item: 'pc-office', output: 'left' } });
    expect(diagnoseProduction(filtered, item).upstream).toBeUndefined();
  });
});
