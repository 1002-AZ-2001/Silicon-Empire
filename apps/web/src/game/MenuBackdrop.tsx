import { applyCommand, createWorld } from '@silicon-empire/simulation';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadSceneAssets, softwareRenderer } from './scene3d/assets';
import { BuildingMaterials, buildingMesh } from './scene3d/buildings';
import { CameraRig } from './scene3d/camera';
import { Scenery } from './scene3d/scenery';
import type { Command, World } from '@silicon-empire/simulation';

/** A small sample factory: a dock, a belt line through the PC machines, storage and power. */
function sampleFactory(): World {
  const commands: Command[] = [
    { kind: 'build', type: 'receiving', x: 22, y: 30, rotation: 1 },
    { kind: 'build-line', tiles: [25, 26, 27].map(x => ({ x, y: 31, rotation: 1 as const })) },
    { kind: 'build', type: 'assembler', x: 28, y: 30, rotation: 1 },
    { kind: 'build-line', tiles: [30, 31].map(x => ({ x, y: 31, rotation: 1 as const })) },
    { kind: 'build', type: 'tester', x: 32, y: 31, rotation: 1 },
    { kind: 'build-line', tiles: [34, 35].map(x => ({ x, y: 31, rotation: 1 as const })) },
    { kind: 'build', type: 'packager', x: 36, y: 30, rotation: 1 },
    { kind: 'build-line', tiles: [38, 39].map(x => ({ x, y: 31, rotation: 1 as const })) },
    { kind: 'build', type: 'shipping', x: 40, y: 30, rotation: 1 },
    { kind: 'build', type: 'warehouse', x: 24, y: 35, rotation: 0 },
    { kind: 'build', type: 'lab', x: 29, y: 35, rotation: 0 },
    { kind: 'build', type: 'headquarters', x: 33, y: 35, rotation: 0 },
    { kind: 'build', type: 'cpu-fab', x: 24, y: 24, rotation: 0 },
    { kind: 'build', type: 'gpu-fab', x: 30, y: 24, rotation: 0 },
    { kind: 'build', type: 'fluid-tank', x: 36, y: 25, rotation: 0 },
    { kind: 'build', type: 'grid-connection', x: 40, y: 25, rotation: 0 },
    ...[38, 40, 42].flatMap(x => [{ kind: 'build', type: 'solar-panel', x, y: 35, rotation: 0 } satisfies Command]),
  ];
  return commands.reduce((world, command) => {
    const result = applyCommand(world, command);
    return result.ok ? result.world : world;
  }, createWorld('sandbox'));
}

/**
 * Main menu background (v0.32.1): the sample factory in 3D, the view circling slowly around it. Without
 * WebGL, or with reduced motion asked, the still picture stays in place or the view stays still.
 */
export default function MenuBackdrop() {
  const mount = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const parent = mount.current;
    if (!parent) return;
    let stopped = false;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let resize: (() => void) | null = null;
    let drawn = false;
    // A software renderer draws the scene once: turning it would keep the processor busy.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || softwareRenderer();
    void (async () => {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return;
      }
      const assets = await loadSceneAssets();
      if (stopped) return;
      const world = sampleFactory();
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xeef6ff, 0x4a5a50, 2.4));
      const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
      sun.position.set(10, 60, 10);
      scene.add(sun);
      scene.add(new Scenery(assets, world.columns, world.rows).group);
      const materials = new BuildingMaterials(assets);
      for (const machine of world.machines) scene.add(buildingMesh(materials, machine));
      const rig = new CameraRig();
      rig.target.set(32, 0, 31);
      rig.setZoom(1.25);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      parent.append(renderer.domElement);
      resize = () => {
        renderer?.setSize(parent.clientWidth, parent.clientHeight);
        rig.resize(parent.clientWidth, parent.clientHeight);
        drawn = false;
      };
      resize();
      window.addEventListener('resize', resize);
      setShown(true);
      let last = 0;
      const loop = (time: number) => {
        if (stopped) return;
        frame = requestAnimationFrame(loop);
        // About 30 frames a second is enough for a slow turn, and spares the processor.
        if (time - last < 33) return;
        last = time;
        if (still && drawn) return;
        if (!still) rig.spin = time / 1000 * 0.06;
        rig.update();
        renderer?.render(scene, rig.camera);
        drawn = true;
      };
      frame = requestAnimationFrame(loop);
    })().catch(() => setShown(false));
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      if (resize) window.removeEventListener('resize', resize);
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, []);

  return <div ref={mount} className={`menu-backdrop${shown ? ' is-shown' : ''}`} aria-hidden="true" />;
}
