import { PIPES } from '@silicon-empire/game-data';
import { powerRatio } from './power';
import type { Machine, World } from './world';
import { footprintOf } from './world';

/**
 * Pipe networks (v0.31.0): groups of pipe tiles joined side by side, and the buildings standing on them.
 * A building whose footprint covers a pipe tile is on that network; it takes or gives fluids there.
 */
export interface PipeNetwork {
  readonly tiles: readonly number[];
  /** Buildings on the network, in ascending id order. */
  readonly machines: readonly number[];
}

const cache = new WeakMap<readonly Machine[], { pipes: readonly number[] | undefined; networks: readonly PipeNetwork[] }>();

export function pipeNetworks(world: Pick<World, 'pipes' | 'machines' | 'columns' | 'rows'>): readonly PipeNetwork[] {
  const cached = cache.get(world.machines);
  if (cached && cached.pipes === world.pipes) return cached.networks;
  const pipes = new Set(world.pipes ?? []);
  const seen = new Set<number>();
  const networks: PipeNetwork[] = [];
  for (const start of world.pipes ?? []) {
    if (seen.has(start)) continue;
    const tiles: number[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length > 0) {
      const tile = queue.pop()!;
      tiles.push(tile);
      const x = tile % world.columns;
      const neighbours = [tile - world.columns, tile + world.columns, x > 0 ? tile - 1 : -1, x < world.columns - 1 ? tile + 1 : -1];
      for (const next of neighbours) {
        if (next >= 0 && pipes.has(next) && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    const covered = new Set(tiles);
    const machines = world.machines.filter(machine => {
      const { x, y, width, height } = footprintOf(machine);
      for (let row = y; row < y + height; row++) {
        for (let column = x; column < x + width; column++) if (covered.has(row * world.columns + column)) return true;
      }
      return false;
    }).map(machine => machine.id).sort((a, b) => a - b);
    networks.push({ tiles: tiles.sort((a, b) => a - b), machines });
  }
  cache.set(world.machines, { pipes: world.pipes, networks });
  return networks;
}

/** Network a building stands on, if any. */
export function networkOf(world: Pick<World, 'pipes' | 'machines' | 'columns' | 'rows'>, id: number): PipeNetwork | undefined {
  return pipeNetworks(world).find(network => network.machines.includes(id));
}

/** Whether a pressurizer with power stands within `pressurizerRange` tiles of a well head (centre to centre). */
export function pressurized(world: World, well: Machine): boolean {
  const centre = (machine: Machine) => {
    const { x, y, width, height } = footprintOf(machine);
    return { x: x + width / 2, y: y + height / 2 };
  };
  const at = centre(well);
  return world.machines.some(machine => {
    if (machine.type !== 'pressurizer' || powerRatio(world, machine) <= 0) return false;
    const other = centre(machine);
    return Math.abs(other.x - at.x) <= PIPES.pressurizerRange && Math.abs(other.y - at.y) <= PIPES.pressurizerRange;
  });
}
