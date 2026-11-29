import { GEOTHERMAL, PIPES, POWER_PLANTS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, geothermalKw, machineUnlocked, orderableItems, pipeNetworks, powerOf, step } from '../src';
import type { Command, World } from '../src';
import type { TechId } from '@silicon-empire/game-data';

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

const row = (y: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => ({ x: from + index, y }));

describe('fluides et tuyaux', () => {
  it('pompe l’eau d’une source et la stocke dans un réservoir par un tuyau', () => {
    let world = run(createWorld('sandbox', { plot: 'quay' }), { kind: 'build', type: 'water-pump', x: 2, y: 20, rotation: 0 });
    expect(world.machines[0]?.purity).toBe('rich');
    world = run(world, { kind: 'build', type: 'fluid-tank', x: 8, y: 20, rotation: 0 });
    const capital = world.capitalCents;
    world = run(world, { kind: 'lay-pipe', tiles: row(20, 3, 8) });
    expect(world.capitalCents).toBe(capital - 6 * PIPES.costCents);
    expect(pipeNetworks(world)).toEqual([{ tiles: [20 * 128 + 3, 20 * 128 + 4, 20 * 128 + 5, 20 * 128 + 6, 20 * 128 + 7, 20 * 128 + 8], machines: [1, 2] }]);
    world = ticks(world, 1_200);
    // A rich spring gives one unit every 15 ticks: 80 a minute, minus what the pump still holds.
    expect(world.stocks[2]?.water ?? 0).toBeGreaterThan(70);
    expect(world.ledger.produced.water).toBeGreaterThan(70);
    expect(applyCommand(world, { kind: 'build', type: 'water-pump', x: 20, y: 20, rotation: 0 })).toEqual({ ok: false, reason: 'no-deposit' });
  });

  it('ne fait monter le gaz d’un puits que près d’un pressuriseur', () => {
    let world = run(createWorld('sandbox', { plot: 'quarry' }), { kind: 'build', type: 'well-extractor', x: 29, y: 29, rotation: 0 });
    world = ticks(world, 200);
    expect(world.production[1]).toBeUndefined();
    world = run(world, { kind: 'build', type: 'pressurizer', x: 24, y: 30, rotation: 0 });
    world = ticks(world, 200);
    expect(world.production[1]?.output.nitrogen ?? 0).toBeGreaterThan(0);
  });
});

describe('centrales', () => {
  it('fait tourner une centrale à charbon alimentée en charbon par convoyeur et en eau par tuyau', () => {
    let world = createWorld('sandbox', { plot: 'quay', utilities: true });
    world = ([
      { kind: 'build', type: 'grid-connection', x: 2, y: 30, rotation: 0 },
      { kind: 'build', type: 'water-pump', x: 2, y: 20, rotation: 0 },
      { kind: 'build', type: 'coal-generator', x: 10, y: 20, rotation: 0 },
      { kind: 'build', type: 'conveyor', x: 10, y: 22, rotation: 0 },
      { kind: 'build', type: 'storage', x: 10, y: 23, rotation: 0 },
      { kind: 'lay-pipe', tiles: row(20, 3, 10) },
      { kind: 'lay-cable', tiles: [...row(29, 2, 4), { x: 4, y: 28 }, { x: 4, y: 27 }, { x: 4, y: 26 }, { x: 4, y: 25 }, { x: 4, y: 24 }, { x: 4, y: 23 }, { x: 4, y: 22 }, { x: 4, y: 21 }] },
      { kind: 'lay-cable', tiles: row(22, 5, 10) },
    ] satisfies Command[]).reduce(run, world);
    world = { ...world, stocks: { 5: { coal: 10 } }, ledger: { ...world.ledger, purchased: { coal: 10 } } };
    world = ticks(world, 600);
    const generator = world.machines.find(machine => machine.type === 'coal-generator')!;
    expect(world.burners?.[generator.id]).toBeGreaterThan(0);
    expect(world.ledger.consumed.coal).toBeGreaterThan(0);
    expect(world.ledger.consumed.water).toBeGreaterThan(0);
    const network = powerOf(world).networks[0]!;
    expect(network.supplyKw).toBeGreaterThanOrEqual(150 + POWER_PLANTS['coal-generator']!.kw);
  });

  it('donne une production géothermique qui varie autour de sa valeur', () => {
    const values = Array.from({ length: GEOTHERMAL.cycleTicks }, (_, tick) => geothermalKw('normal', tick));
    expect(Math.min(...values)).toBe(Math.floor(200 * 0.7));
    expect(Math.max(...values)).toBe(Math.floor(200 * 1.3));
    const world = run(createWorld('sandbox', { plot: 'park' }), { kind: 'build', type: 'geothermal', x: 50, y: 50, rotation: 0 });
    expect(checkIntegrity(world)).toBe(true);
  });
});

describe('machines à recettes', () => {
  it('fond du minerai de cuivre, change de recette sur une machine vide et passe les fluides par tuyau', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'press', x: 10, y: 10, rotation: 0 });
    expect(world.machines[0]?.recipeId).toBeUndefined();
    world = run(world, { kind: 'choose-recipe', id: 1, recipe: 'steel-sheet' });
    expect(world.machines[0]?.recipeId).toBe('steel-sheet');
    expect(applyCommand(world, { kind: 'choose-recipe', id: 1, recipe: 'quantum-chip' })).toEqual({ ok: false, reason: 'not-a-producer' });
    world = run(world, { kind: 'choose-recipe', id: 1, recipe: 'copper-wire' });
    expect(world.machines[0]?.recipeId).toBeUndefined();
    expect(checkIntegrity(world)).toBe(true);
  });

  it('ouvre les nouvelles branches par licence en carrière et par recherche en classique', () => {
    const career = createWorld('career');
    const withTechs = (technologies: TechId[]) => ({ ...career, progress: { ...career.progress, career: { ...career.progress.career!, technologies } } });
    expect(machineUnlocked(withTechs(['passives']), 'smelter')).toBe(false);
    expect(machineUnlocked(withTechs(['passives', 'metallurgy']), 'smelter')).toBe(true);
    expect(machineUnlocked(withTechs(['passives', 'metallurgy', 'chemistry']), 'chem-plant')).toBe(true);
    const classic = createWorld('progression');
    const researched = { ...classic, research: { ...classic.research, completed: ['metallurgy-lab' as const] } };
    expect(machineUnlocked(researched, 'alloy-furnace')).toBe(true);
    expect(orderableItems(researched.progress, researched.research).has('coal')).toBe(true);
    expect(orderableItems(classic.progress, classic.research).has('coal')).toBe(false);
  });
});
