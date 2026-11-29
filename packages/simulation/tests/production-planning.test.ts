import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, diagnoseProduction, planProduction, powerUse, productionOptions, step } from '../src';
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
      { kind: 'set-cadence', id: 1, cadence: 50 },
      { kind: 'set-alternate-recipe', id: 1, alternate: true },
    ] satisfies Command[]).reduce(run, createWorld('sandbox', { utilities: true }));
    const materials = { 'ceramic-powder': 2, 'copper-foil': 4 };
    const stocked = { ...built, stocks: { 1: materials }, ledger: { ...built.ledger, purchased: materials } };
    expect(powerUse(stocked.machines[0]!)).toBe(6);
    const started = step(stocked);
    expect(started.production[1]?.batch).toMatchObject({ remaining: 600, duration: 600 });
    expect(started.finished).toBeUndefined();
    expect(applyCommand(started, { kind: 'set-alternate-recipe', id: 1, alternate: false })).toEqual({ ok: false, reason: 'production-busy' });

    const faster = run(started, { kind: 'set-cadence', id: 1, cadence: 150 });
    expect(powerUse(faster.machines[0]!)).toBe(18);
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
    expect(applyCommand(stocked, { kind: 'set-alternate-recipe', id: 1, alternate: true })).toEqual({
      ok: false, reason: 'incompatible-inputs',
    });
  });

  it('estime le nombre de machines, les entrées et la puissance pour une recette alternative', () => {
    const option = productionOptions(createWorld()).find(candidate => candidate.type === 'capacitor-press' && candidate.alternateRecipe);
    if (!option) throw new Error('recette alternative absente');
    expect(planProduction(option, 50, 6)).toMatchObject({
      each: 2, machines: 3, demandKw: 18,
      inputs: expect.arrayContaining([{ item: 'ceramic-powder', rate: 6 }, { item: 'copper-foil', rate: 12 }]),
    });
    const tester = productionOptions(createWorld()).find(candidate => candidate.type === 'tester' && candidate.model === 'professional');
    if (!tester) throw new Error('recette de contrôle absente');
    expect(planProduction(tester, 100, 2.625)).toMatchObject({
      each: 2.625, machines: 1, inputs: [{ item: 'pc-professional', rate: 3 }],
    });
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
