import { describe, expect, it } from 'vitest';
import { Simulation, applyCommand, createWorld } from '@silicon-empire/simulation';
import type { Command, World } from '@silicon-empire/simulation';
import { createWorkshopControls, machinesIn } from './controls';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

/** Sandbox workshop with three storage racks in a row (ids 1 to 3). */
function racks() {
  let world = createWorld('sandbox');
  for (const x of [40, 42, 44]) world = run(world, { kind: 'build', type: 'storage', x, y: 40, rotation: 0 });
  const simulation = new Simulation(world);
  return { simulation, controls: createWorkshopControls(simulation, 0) };
}

describe('outils d’édition', () => {
  it('sélectionne les équipements touchés par un rectangle et les démolit en une fois', () => {
    const { simulation, controls } = racks();
    const before = simulation.getSnapshot().capitalCents;
    // Corners can be given in any order.
    expect(machinesIn(simulation.getSnapshot(), { x: 44, y: 41 }, { x: 40, y: 40 }).map(machine => machine.id)).toEqual([1, 2, 3]);
    expect(machinesIn(simulation.getSnapshot(), { x: 41, y: 41 }, { x: 43, y: 40 }).map(machine => machine.id)).toEqual([2]);
    controls.selectTool('demolish');
    controls.startArea({ x: 40, y: 40 });
    controls.extendArea({ x: 42, y: 40 });
    expect(controls.finishArea()).toBe(true);
    expect(controls.store.getState().demolition).toEqual([1, 2]);
    controls.confirmDemolition();
    const world = simulation.getSnapshot();
    expect(world.machines.map(machine => machine.id)).toEqual([3]);
    expect(world.capitalCents).toBeGreaterThan(before);
    expect(controls.store.getState().demolition).toEqual([]);
  });

  it('un glissé sur une seule case reste un clic simple', () => {
    const { controls } = racks();
    controls.selectTool('demolish');
    controls.startArea({ x: 40, y: 40 });
    expect(controls.finishArea()).toBe(false);
    expect(controls.store.getState().area).toBeNull();
    controls.activateTile({ x: 40, y: 40 });
    expect(controls.store.getState().demolition).toEqual([1]);
  });

  it('déplace un équipement en deux clics et le fait pivoter entre-temps', () => {
    const { simulation, controls } = racks();
    controls.selectTool('move');
    controls.activateTile({ x: 44, y: 40 });
    expect(controls.store.getState().moving).toEqual({ id: 3, rotation: 0 });
    controls.rotate();
    controls.activateTile({ x: 50, y: 50 });
    expect(controls.store.getState().moving).toBeNull();
    expect(simulation.getSnapshot().machines.find(machine => machine.id === 3)).toMatchObject({ x: 50, y: 50, rotation: 1 });
  });

  it('refuse une destination occupée et garde l’équipement en main', () => {
    const { simulation, controls } = racks();
    controls.selectTool('move');
    controls.activateTile({ x: 44, y: 40 });
    controls.activateTile({ x: 40, y: 40 });
    expect(controls.store.getState().moving).toEqual({ id: 3, rotation: 0 });
    expect(controls.store.getState().feedback?.kind).toBe('error');
    expect(simulation.getSnapshot().machines.find(machine => machine.id === 3)).toMatchObject({ x: 44, y: 40 });
  });
});
