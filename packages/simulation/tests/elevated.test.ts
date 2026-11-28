import { ELEVATED, MACHINES } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, machineAt, step } from '../src';
import type { Command, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

const north = (x: number, y: number) => ({ x, y, rotation: 0 as const });
const east = (x: number, y: number) => ({ x, y, rotation: 1 as const });

/**
 * Dock (1) at 30,40 sends north: conveyor, ramp up, two upper conveyors over an east-west ground line
 * and a wall, ramp down, conveyor, storage.
 */
function bridge(): World {
  let world = run(createWorld('sandbox'), { kind: 'build', type: 'receiving', x: 30, y: 40, rotation: 0 });
  world = run(world, { kind: 'build', type: 'conveyor', ...north(31, 39) });
  world = run(world, { kind: 'build', type: 'ramp-up', ...north(31, 38) });
  world = run(world, { kind: 'build-line', tiles: [28, 29, 30, 31, 32, 33].map(x => east(x, 37)) });
  world = run(world, { kind: 'build', type: 'wall', ...north(31, 36) });
  world = run(world, { kind: 'build-line', tiles: [north(31, 37), north(31, 36)], elevated: true });
  world = run(world, { kind: 'build', type: 'ramp-down', ...north(31, 35) });
  world = run(world, { kind: 'build', type: 'conveyor', ...north(31, 34) });
  return run(world, { kind: 'build', type: 'storage', ...north(31, 33) });
}

describe('convoyeurs à l’étage', () => {
  it('pose un convoyeur à l’étage au-dessus d’un tapis et d’un mur, au double du prix', () => {
    const world = bridge();
    const upper = world.machines.filter(machine => machine.elevated);
    expect(upper.map(machine => [machine.x, machine.y])).toEqual([[31, 37], [31, 36]]);
    expect(upper.every(machine => machine.paidCents === MACHINES.conveyor.costCents * ELEVATED.costFactor)).toBe(true);
    expect(machineAt(world, { x: 31, y: 37 })?.elevated).toBeUndefined();
    expect(machineAt(world, { x: 31, y: 37 }, true)?.elevated).toBe(true);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('fait monter, passer et redescendre les unités sans toucher la ligne du dessous', () => {
    let world = bridge();
    const storage = world.machines[world.machines.length - 1]!.id;
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    for (let tick = 0; tick < 400; tick++) world = step(world);
    expect(world.stocks[storage]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
    const ground = world.machines.filter(machine => machine.y === 37 && !machine.elevated);
    expect(ground.every(machine => (world.belts[machine.id] ?? []).length === 0)).toBe(true);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('refuse l’étage au-dessus d’une machine, sur une rampe ou pour autre chose qu’un convoyeur', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'storage', ...north(10, 10) });
    world = run(world, { kind: 'build', type: 'ramp-up', ...north(12, 10) });
    expect(applyCommand(world, { kind: 'build', type: 'conveyor', ...north(10, 10), elevated: true })).toEqual({ ok: false, reason: 'occupied' });
    expect(applyCommand(world, { kind: 'build', type: 'conveyor', ...north(12, 10), elevated: true })).toEqual({ ok: false, reason: 'occupied' });
    expect(applyCommand(world, { kind: 'build', type: 'storage', ...north(20, 20), elevated: true })).toEqual({ ok: false, reason: 'not-elevatable' });
    // A machine cannot go under an upper conveyor either.
    world = run(world, { kind: 'build', type: 'conveyor', ...north(14, 10), elevated: true });
    expect(applyCommand(world, { kind: 'build', type: 'storage', ...north(14, 10) })).toEqual({ ok: false, reason: 'occupied' });
    expect(run(world, { kind: 'build', type: 'conveyor', ...east(14, 10) }).machines.length).toBe(4);
    expect(checkIntegrity({ ...world, machines: world.machines.map(machine => machine.id === 1 ? { ...machine, elevated: true } : machine) })).toBe(false);
  });

  it('demande les rampes débloquées', () => {
    const start = createWorld('career');
    // Unchecked fixture: capital granted directly, only the unlock rule matters here.
    const career = { ...start, capitalCents: 100_000, progress: { ...start.progress, career: { ...start.progress.career!, specialty: 'passives' as const } } };
    expect(applyCommand(career, { kind: 'build', type: 'conveyor', ...north(31, 33) }).ok).toBe(true);
    expect(applyCommand(career, { kind: 'build', type: 'conveyor', ...north(31, 33), elevated: true })).toEqual({ ok: false, reason: 'locked' });
  });
});
