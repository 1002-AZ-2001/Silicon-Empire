import { TUNNEL } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, createWorld, step, tunnelExitOf } from '../src';
import type { Command, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

const build = (type: Extract<Command, { kind: 'build' }>['type'], x: number, y: number): Command =>
  ({ kind: 'build', type, x, y, rotation: 0 });

/** Dock (1) at 30,40 feeding north: conveyor (2), tunnel entrance (3), a crossing line, an exit, a conveyor and a storage. */
function crossing(gap = 2): World {
  let world = run(createWorld('sandbox'), build('receiving', 30, 40));
  world = run(world, build('conveyor', 31, 39));
  world = run(world, build('tunnel-entrance', 31, 38));
  // An east-west line the units pass under.
  world = run(world, { kind: 'build-line', tiles: [29, 30, 31, 32, 33].map(x => ({ x, y: 37, rotation: 1 as const })) });
  const exitY = 38 - gap - 1;
  world = run(world, build('tunnel-exit', 31, exitY));
  world = run(world, build('conveyor', 31, exitY - 1));
  return run(world, build('storage', 31, exitY - 2));
}

describe('tunnels', () => {
  it('relie une entrée à la première sortie dans le même sens, à portée', () => {
    const world = crossing(1);
    expect(tunnelExitOf(world, 3)?.type).toBe('tunnel-exit');
    const far = crossing(TUNNEL.maxGap + 1);
    expect(tunnelExitOf(far, 3)).toBeUndefined();
    expect(tunnelExitOf(crossing(TUNNEL.maxGap), 3)?.type).toBe('tunnel-exit');
  });

  it('fait passer les unités sous la ligne croisée jusqu’au casier', () => {
    let world = crossing(1);
    const storage = world.machines[world.machines.length - 1]!.id;
    world = run(world, { kind: 'purchase', id: 1, lines: [{ item: 'copper-foil', supplier: 'express', lots: 1 }] });
    for (let tick = 0; tick < 300; tick++) world = step(world);
    expect(world.stocks[storage]?.['copper-foil'] ?? 0).toBeGreaterThan(0);
    // Nothing went onto the crossing line.
    expect(world.machines.filter(machine => machine.y === 37).every(machine => (world.belts[machine.id] ?? []).length === 0)).toBe(true);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('n’accepte rien dans une sortie depuis l’extérieur et s’arrête à une autre entrée', () => {
    let world = run(createWorld('sandbox'), { kind: 'build', type: 'tunnel-exit', x: 10, y: 10, rotation: 0 });
    world = run(world, { kind: 'build', type: 'conveyor', x: 10, y: 11, rotation: 0 });
    world = run(world, { kind: 'build', type: 'tunnel-entrance', x: 10, y: 14, rotation: 0 });
    world = run(world, { kind: 'build', type: 'tunnel-entrance', x: 10, y: 12, rotation: 0 });
    // The conveyor behind the exit leads nowhere; the far entrance meets the near one first.
    expect(tunnelExitOf(world, 4)?.id).toBe(1);
    expect(tunnelExitOf(world, 3)).toBeUndefined();
  });
});
