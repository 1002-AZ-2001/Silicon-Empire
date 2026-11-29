import { MACHINES, isConveyor } from '@silicon-empire/game-data';
import { footprintOf } from '@silicon-empire/simulation';
import * as THREE from 'three';
import type { ConveyorType, MachineType } from '@silicon-empire/game-data';
import type { Placement } from '@silicon-empire/simulation';
import type { SceneAssets } from './assets';

/** Height of the upper level of conveyors, in tiles. */
export const UPPER_Y = 1.1;

const LOW = 0.12;
/** Height of each building's block, in tiles: belts lie flat, power plants and fabs rise. */
const HEIGHTS: Partial<Record<MachineType, number>> = {
  conveyor: LOW, 'conveyor-fast': LOW, 'conveyor-express': LOW, 'ramp-up': 0.55, 'ramp-down': 0.55,
  'tunnel-entrance': 0.4, 'tunnel-exit': 0.4, splitter: 0.35, merger: 0.35, 'smart-splitter': 0.4,
  wall: 1.4, door: 0.06, sofa: 0.35, coffee: 0.55, desk: 0.45, workstation: 0.55, 'air-filter': 0.9, plant: 0.7,
  'solar-panel': 0.25, battery: 0.7, ups: 0.6, 'grid-connection': 1.2, generator: 0.9, storage: 0.7, warehouse: 1.3,
  receiving: 0.8, shipping: 0.8, headquarters: 1.8, lab: 1.3, extractor: 1.1, 'water-pump': 0.8, 'oil-pump': 1.2,
  pressurizer: 1.4, 'well-extractor': 1.6, 'fluid-tank': 1.5, 'biomass-burner': 1.2, 'coal-generator': 1.6,
  'fuel-generator': 1.4, geothermal: 1.3, 'nuclear-plant': 2.8, 'fusion-reactor': 2.2, 'chem-plant': 1.7,
  'fab-line': 1.3, 'ion-implanter': 1.5, 'quantum-fab': 1.8, 'cpu-fab': 1.4, 'gpu-fab': 1.4, 'ram-fab': 1.4,
};

export function heightOf(type: MachineType): number {
  return HEIGHTS[type] ?? 0.9;
}

/** Shared unit shapes: every block and plate is one of them, scaled. */
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** Materials of the buildings, shared by every copy; ghosts get see-through copies. */
export class BuildingMaterials {
  private readonly tops = new Map<string, THREE.Material>();
  private readonly sides = new Map<string, THREE.Material>();
  readonly pillar = new THREE.MeshLambertMaterial({ color: 0x9aa29a });
  readonly belt = new THREE.MeshLambertMaterial({ color: 0x1d2523 });

  constructor(private readonly assets: SceneAssets) {}

  top(type: MachineType, ghost = false): THREE.Material {
    const key = `${type}:${ghost}`;
    let material = this.tops.get(key);
    if (!material) {
      material = new THREE.MeshLambertMaterial({
        map: this.assets.machines[type], transparent: true, alphaTest: ghost ? 0 : 0.5, opacity: ghost ? 0.6 : 1, depthWrite: !ghost,
      });
      this.tops.set(key, material);
    }
    return material;
  }

  side(type: MachineType, ghost = false): THREE.Material {
    const key = `${type}:${ghost}`;
    let material = this.sides.get(key);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color: this.assets.machineColors[type], transparent: ghost, opacity: ghost ? 0.45 : 1, depthWrite: !ghost });
      this.sides.set(key, material);
    }
    return material;
  }

  /** Belt print of a tier, straight or turning, scrolled by the scene. */
  beltTop(type: ConveyorType, turn: boolean): THREE.Material {
    const key = `belt:${type}:${turn}`;
    let material = this.tops.get(key);
    if (!material) {
      const texture = turn ? this.assets.belts[type].turn : this.assets.belts[type].straight;
      material = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
      this.tops.set(key, material);
    }
    return material;
  }
}

/** Where a belt's units come from, for its turning print: the side it is fed from, if it turns. */
export interface BeltShape {
  readonly turn: boolean;
  /** The print brings units from the west of a north-facing belt; mirrored, from the east. */
  readonly mirrored: boolean;
}

/**
 * A building as a block standing on its footprint, its art on the roof. Conveyors are flat belts whose
 * print scrolls; on the upper level they stand on two pillars.
 */
export function buildingMesh(
  materials: BuildingMaterials, placement: Placement, options: { ghost?: boolean; belt?: BeltShape } = {},
): THREE.Group {
  const group = new THREE.Group();
  const { x, y, width, height } = footprintOf(placement);
  const ghost = options.ghost ?? false;
  const base = placement.elevated ? UPPER_Y : 0;
  const tall = heightOf(placement.type);
  group.position.set(x + width / 2, base, y + height / 2);

  const body = new THREE.Mesh(BOX, isConveyor(placement.type) && !ghost ? materials.belt : materials.side(placement.type, ghost));
  // A small gap between neighbours keeps blocks apart; belts join edge to edge.
  const inset = isConveyor(placement.type) ? 0 : 0.06;
  body.scale.set(width - inset, tall, height - inset);
  body.position.y = tall / 2;
  body.castShadow = !ghost;
  body.receiveShadow = true;
  group.add(body);

  const roof = new THREE.Mesh(PLANE, isConveyor(placement.type) && !ghost
    ? materials.beltTop(placement.type as ConveyorType, options.belt?.turn ?? false)
    : materials.top(placement.type, ghost));
  // The art is drawn for the unturned building; it turns with it, clockwise seen from above.
  const definition = MACHINES[placement.type];
  roof.scale.set(definition.width - inset, 1, definition.height - inset);
  if (options.belt?.mirrored) roof.scale.x *= -1;
  roof.rotation.y = -placement.rotation * Math.PI / 2;
  roof.position.y = tall + 0.002;
  roof.receiveShadow = true;
  group.add(roof);

  if (placement.elevated && !ghost) {
    for (const side of [-0.32, 0.32]) {
      const pillar = new THREE.Mesh(BOX, materials.pillar);
      pillar.scale.set(0.12, UPPER_Y, 0.12);
      pillar.position.set(side, -UPPER_Y / 2, side);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }
  group.userData.height = base + tall;
  return group;
}
