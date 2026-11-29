import { ALTERNATE_RECIPES, CLOCK, COMPONENT_RECIPES, MACHINES, POWER_USE_KW, PROTOTYPE, clockPowerPercent } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import {
  RateMeter, applyCommand, batchTicks, checkIntegrity, createWorld, factoryBalance, linksOf, planProduction, powerUse, prototypeCost,
  researchAvailable, step,
} from '../src';
import type { Command, Progress, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(`${command.kind}: ${result.reason}`);
  return result.world;
}

function ticks(world: World, count: number, until?: (world: World) => boolean): World {
  let current = world;
  for (let tick = 0; tick < count && !until?.(current); tick++) {
    current = step(current);
    if (!checkIntegrity(current)) throw new Error(`Monde incohérent au tick ${current.tick}`);
  }
  return current;
}

const north = (x: number, y: number) => ({ x, y, rotation: 0 as const });

describe('cadence réglable', () => {
  it('règle la cadence de 10 % à 100 %, plus haut avec des modules payés et rendus au même prix', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'copper-mill', ...north(10, 10) });
    const capital = world.capitalCents;
    expect(applyCommand(world, { kind: 'set-clock', id: 1, clock: 150 })).toEqual({ ok: false, reason: 'invalid-clock' });
    expect(applyCommand(world, { kind: 'set-clock', id: 1, clock: 9 })).toEqual({ ok: false, reason: 'invalid-clock' });
    world = run(world, { kind: 'set-modules', id: 1, modules: 3 });
    expect(world.capitalCents).toBe(capital - 3 * CLOCK.moduleCents);
    world = run(world, { kind: 'set-clock', id: 1, clock: 250 });
    expect(checkIntegrity(world)).toBe(true);
    // Removing modules lowers the clock to the new ceiling and gives the money back.
    world = run(world, { kind: 'set-modules', id: 1, modules: 1 });
    expect(world.machines[0]).toMatchObject({ clock: 150, modules: 1, paidCents: MACHINES['copper-mill'].costCents + CLOCK.moduleCents });
    expect(world.capitalCents).toBe(capital - CLOCK.moduleCents);
    world = run(world, { kind: 'set-modules', id: 1, modules: 0 });
    expect(world.machines[0]?.clock).toBeUndefined();
    expect(world.machines[0]?.modules).toBeUndefined();
    expect(checkIntegrity(world)).toBe(true);
  });

  it('divise le temps de lot par la cadence et fait croître la puissance plus vite que la vitesse', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'copper-mill', ...north(10, 10) });
    const recipe = COMPONENT_RECIPES['copper-mill'];
    expect(batchTicks(recipe, world.machines[0])).toBe(120);
    world = run(world, { kind: 'set-clock', id: 1, clock: 50 });
    expect(batchTicks(recipe, world.machines[0])).toBe(240);
    expect(powerUse(world.machines[0]!)).toBe(Math.ceil(POWER_USE_KW['copper-mill']! * clockPowerPercent(50) / 100));
    expect(clockPowerPercent(100)).toBe(100);
    expect(clockPowerPercent(250)).toBe(395);
    expect(clockPowerPercent(50)).toBe(35);
  });

  it('refuse la cadence sur un bâtiment sans production', () => {
    const world = run(createWorld('sandbox'), { kind: 'build', type: 'storage', ...north(10, 10) });
    expect(applyCommand(world, { kind: 'set-clock', id: 1, clock: 50 })).toEqual({ ok: false, reason: 'not-clockable' });
    expect(applyCommand(world, { kind: 'set-modules', id: 1, modules: 1 })).toEqual({ ok: false, reason: 'not-clockable' });
  });
});

/** Storage (1) holding tested office PCs, conveyor (2), laboratory (3), in a progression workshop that has the laboratory. */
function labLine(): World {
  const progress: Progress = { ...createWorld('progression').progress, completed: ['assembly-bench', 'quality-control', 'flow-control'] };
  let world: World = { ...createWorld('progression'), progress };
  world = ([
    { kind: 'build', type: 'storage', x: 10, y: 12, rotation: 0 },
    { kind: 'build', type: 'conveyor', x: 10, y: 11, rotation: 0 },
    { kind: 'build', type: 'lab', x: 10, y: 9, rotation: 0 },
  ] satisfies Command[]).reduce(run, world);
  const delivered = { 'case-standard': 10, 'psu-650': 10, 'pc-office': 5, 'pc-office-tested': 10 };
  return {
    ...world,
    stocks: { 1: { 'pc-office-tested': 30 } },
    ledger: {
      ...world.ledger,
      purchased: { 'case-standard': 10, 'psu-650': 10 },
      produced: { 'pc-office': 5, 'pc-office-tested': 40 },
      delivered,
    },
  };
}

describe('recettes alternatives', () => {
  it('analyse un prototype, propose deux alternatives de raffinerie et garde celle choisie', () => {
    let world = labLine();
    expect(checkIntegrity(world)).toBe(true);
    expect(researchAvailable(world.progress, world.research, PROTOTYPE)).toBe(true);
    expect(prototypeCost(world.progress, 0)).toEqual({ 'pc-office-tested': 10 });
    world = run(world, { kind: 'select-research', research: PROTOTYPE });
    world = ticks(world, 4_000, current => current.research.offer.length > 0);
    expect(world.research.offer).toEqual(['copper-mill', 'kiln']);
    expect(researchAvailable(world.progress, world.research, PROTOTYPE)).toBe(false);
    expect(applyCommand(world, { kind: 'choose-alternate', machine: 'ferrite-furnace' })).toEqual({ ok: false, reason: 'not-offered' });
    world = run(world, { kind: 'choose-alternate', machine: 'kiln' });
    expect(world.research).toMatchObject({ alternates: ['kiln'], offer: [] });
    expect(checkIntegrity(world)).toBe(true);
    // The next prototype costs more and offers what is still locked.
    expect(prototypeCost(world.progress, 1)).toEqual({ 'pc-office-tested': 15 });
  });

  it('fait tourner l’alternative débloquée sur une machine vide', () => {
    let world = run(createWorld('progression'), { kind: 'build', type: 'kiln', ...north(10, 10) });
    expect(applyCommand(world, { kind: 'set-recipe', id: 1, alternate: true })).toEqual({ ok: false, reason: 'recipe-locked' });
    world = { ...world, research: { ...world.research, alternates: ['kiln'] } };
    world = run(world, { kind: 'set-recipe', id: 1, alternate: true });
    expect(world.machines[0]?.alternate).toBe(true);
    expect(linksOf(world).producers[0]?.recipe).toBe(ALTERNATE_RECIPES.kiln);
    world = run(world, { kind: 'set-recipe', id: 1, alternate: false });
    expect(world.machines[0]?.alternate).toBeUndefined();
  });

  it('donne toutes les alternatives en bac à sable', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'pcb-etcher', ...north(10, 10) });
    world = run(world, { kind: 'set-recipe', id: 1, alternate: true });
    expect(checkIntegrity(world)).toBe(true);
    expect(researchAvailable(world.progress, world.research, PROTOTYPE)).toBe(false);
  });
});

describe('taux et planificateur', () => {
  it('calcule machines, cadence, achats et puissance pour un débit visé', () => {
    const world = createWorld('sandbox');
    // A copper mill makes 10 foils a minute from 20 ores; an extractor digs 20 ores a minute on a normal deposit.
    const plan = planProduction(world, 'copper-foil', 15, { make: ['copper-ore'] });
    const mill = plan.steps.find(step => step.item === 'copper-foil');
    expect(mill).toMatchObject({ type: 'copper-mill', count: 2, clock: 75, exact: 1.5 });
    // Ores dug in-house: the extractors are planned too.
    expect(plan.steps.find(step => step.item === 'copper-ore')).toMatchObject({ type: 'extractor', count: 2, clock: 75 });
    expect(plan.purchases).toEqual([]);
    expect(plan.powerKw).toBe(plan.steps.reduce((total, step) => total + step.powerKw, 0));
  });

  it('achète ce qui se vend sauf demande contraire, et suit l’alternative choisie', () => {
    const world = createWorld('sandbox');
    const bought = planProduction(world, 'capacitor-reel', 5);
    expect(bought.steps.map(step => step.item)).toEqual(['capacitor-reel']);
    expect(bought.purchases.map(line => [line.item, line.perMinute])).toEqual([['ceramic-powder', 10], ['copper-foil', 5]]);
    const film = planProduction(world, 'capacitor-reel', 4, { alternates: ['capacitor-press'], make: ['copper-foil'] });
    expect(film.steps.find(step => step.item === 'capacitor-reel')?.alternate).toBe(true);
    expect(film.steps.find(step => step.item === 'copper-foil')?.perMinute).toBe(12);
  });

  it('dresse le bilan nominal de l’usine', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'copper-mill', ...north(10, 10) });
    world = run(world, { kind: 'set-clock', id: 1, clock: 50 });
    expect(factoryBalance(world)).toEqual([
      { item: 'copper-foil', produced: 5, consumed: 0 },
      { item: 'copper-ore', produced: 0, consumed: 10 },
    ]);
  });

  it('mesure les unités réellement finies sur la dernière minute', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'storage', ...north(10, 13) });
    world = run(world, { kind: 'build', type: 'conveyor', ...north(10, 12) });
    world = run(world, { kind: 'build', type: 'copper-mill', ...north(10, 10) });
    world = { ...world, stocks: { 1: { 'copper-ore': 40 } }, ledger: { ...world.ledger, purchased: { 'copper-ore': 40 } } };
    const meter = new RateMeter();
    for (let tick = 0; tick < 1_200; tick++) {
      const next = step(world);
      meter.record(world, next);
      world = next;
    }
    const mill = world.machines.find(machine => machine.type === 'copper-mill')!;
    // Less than the nominal 10 a minute: the first ores take a while to arrive and the output stays blocked.
    const measured = meter.perMinute(mill.id, world.tick);
    expect(measured).not.toBeNull();
    expect(measured!).toBeGreaterThan(0);
    expect(measured!).toBeLessThanOrEqual(10);
  });
});

describe('liaisons', () => {
  it('un répartiteur collé à n’importe quel bord d’un bâtiment l’alimente', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'shipping', ...north(10, 10) });
    // Top edge of the dock, where it has no input port.
    world = run(world, { kind: 'build', type: 'splitter', x: 11, y: 9, rotation: 2 });
    expect(linksOf(world).routers[0]?.outputs).toContainEqual({ kind: 'stock', id: 1 });
  });

  it('les presses ont une deuxième entrée pour leur deuxième composant', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'capacitor-press', ...north(10, 10) });
    world = run(world, { kind: 'build', type: 'conveyor', ...north(10, 12) });
    world = run(world, { kind: 'build', type: 'conveyor', ...north(11, 12) });
    expect(linksOf(world).conveyors.map(conveyor => conveyor.target)).toEqual([{ kind: 'stock', id: 1 }, { kind: 'stock', id: 1 }]);
  });

  it('pose les rampes d’une ligne à l’étage au-dessus d’un sol libre, et les objets passent', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'receiving', x: 30, y: 40, rotation: 0 });
    world = run(world, { kind: 'build-line', tiles: [32, 33, 34, 35, 36].map(x => ({ x, y: 37, rotation: 1 as const })) });
    world = run(world, { kind: 'build', type: 'conveyor', ...north(31, 39) });
    world = run(world, {
      kind: 'build-line', elevated: true, ramps: true,
      tiles: [38, 37, 36, 35].map(y => north(31, y)),
    });
    expect(world.machines.filter(machine => machine.x === 31).map(machine => [machine.type, machine.y, machine.elevated ?? false])).toEqual([
      ['conveyor', 39, false], ['ramp-up', 38, false], ['conveyor', 37, true], ['conveyor', 36, true], ['ramp-down', 35, false],
    ]);
    world = run(world, { kind: 'build', type: 'storage', ...north(31, 34) });
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    world = ticks(world, 600);
    const storage = world.machines.find(machine => machine.type === 'storage')!;
    expect(world.stocks[storage.id]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
  });
});
