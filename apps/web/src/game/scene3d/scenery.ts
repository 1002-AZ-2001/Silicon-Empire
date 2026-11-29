import { LAND } from '@silicon-empire/game-data';
import { parcelBounds } from '@silicon-empire/simulation';
import * as THREE from 'three';
import { RING_TILES, decorAt, seasonOf } from '../landscape';
import { BOX, PLANE } from './buildings';
import type { World } from '@silicon-empire/simulation';
import type { Season } from '../landscape';
import type { SceneAssets } from './assets';

const SIDEWALK = 1;
const ROAD = 2;
/** Tiles in the repeated concrete pattern, marked by a cross at its corner. */
const PATTERN_TILES = 8;

/** Concrete floor of the workshop: one 8 × 8 tile sector, repeated. */
function concreteTexture(): THREE.Texture {
  const size = 32;
  const side = PATTERN_TILES * size;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d');
  if (context) {
    const panels = ['#b9c4bf', '#bcc7c2', '#b6c2bc', '#bfc9c4'];
    for (let y = 0; y < PATTERN_TILES; y++) {
      for (let x = 0; x < PATTERN_TILES; x++) {
        const left = x * size;
        const top = y * size;
        const grain = (x * 1259) ^ (y * 12407);
        context.fillStyle = panels[grain & 3] ?? '#26312f';
        context.fillRect(left, top, size, size);
        context.fillStyle = '#a3afa9';
        context.fillRect(left, top, size, 1);
        context.fillRect(left, top, 1, size);
        context.fillStyle = '#cdd6d1';
        context.fillRect(left + 2, top + 2, 1, 1);
        context.fillRect(left + 12 + ((grain >> 2) & 7), top + 13 + ((grain >> 5) & 7), 2, 1);
      }
    }
    context.fillStyle = '#7d8a83';
    context.fillRect(0, 0, 6, 1);
    context.fillRect(side - 5, 0, 5, 1);
    context.fillRect(0, 0, 1, 6);
    context.fillRect(0, side - 5, 1, 5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Colours of the trees and bushes by season. */
const FOLIAGE: Record<Season, { tree: number; pine: number; bush: number }> = {
  winter: { tree: 0xc9d3d6, pine: 0x2f4a3c, bush: 0x8a9a94 },
  spring: { tree: 0x6dbb5a, pine: 0x2f6b46, bush: 0x8fcf6a },
  summer: { tree: 0x3f8f45, pine: 0x285c3c, bush: 0x4f9a48 },
  autumn: { tree: 0xd08a3a, pine: 0x2c5a3e, bush: 0xb26a32 },
};

/** A plate lying on the ground, covering a rectangle of tiles. */
function plate(material: THREE.Material, x: number, y: number, width: number, height: number, level: number): THREE.Mesh {
  const mesh = new THREE.Mesh(PLANE, material);
  mesh.scale.set(width, 1, height);
  mesh.position.set(x + width / 2, level, y + height / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** Texture of a material repeated once per `tiles` tiles over a rectangle. */
function tiled(texture: THREE.Texture, width: number, height: number, tiles = 1): THREE.MeshLambertMaterial {
  const copy = texture.clone();
  copy.wrapS = copy.wrapT = THREE.RepeatWrapping;
  copy.repeat.set(width / tiles, height / tiles);
  copy.needsUpdate = true;
  return new THREE.MeshLambertMaterial({ map: copy });
}

/**
 * Ground and scenery: the workshop's concrete, fields and trees around it, a sidewalk and a road, the
 * fields of the parcels not owned yet and the outer wall of the factory. Trees and grass follow the season.
 */
export class Scenery {
  readonly group = new THREE.Group();
  private readonly seasonal = new THREE.Group();
  private readonly fields = new THREE.Group();
  private season: Season | null = null;
  private parcels: World['parcels'] | null = null;
  private readonly owned: THREE.Material[] = [];

  constructor(private readonly assets: SceneAssets, private readonly columns: number, private readonly rows: number) {
    const floor = tiled(concreteTexture(), columns, rows, PATTERN_TILES);
    this.owned.push(floor);
    this.group.add(plate(floor, 0, 0, columns, rows, 0));
    const strips = (offset: number, thickness: number, texture: THREE.Texture, level: number) => {
      const outer = offset + thickness;
      const horizontal = tiled(texture, columns + 2 * outer, thickness);
      const vertical = tiled(texture, thickness, rows + 2 * offset);
      this.owned.push(horizontal, vertical);
      this.group.add(
        plate(horizontal, -outer, -outer, columns + 2 * outer, thickness, level),
        plate(horizontal, -outer, rows + offset, columns + 2 * outer, thickness, level),
        plate(vertical, -outer, -offset, thickness, rows + 2 * offset, level),
        plate(vertical, columns + offset, -offset, thickness, rows + 2 * offset, level),
      );
    };
    strips(0, SIDEWALK, assets.sidewalk, -0.01);
    strips(SIDEWALK, ROAD, assets.asphalt, -0.012);
    this.addRoadMarks();
    this.group.add(this.seasonal, this.fields);
  }

  /** Dashed centre line of the road and street lamps along the sidewalk. */
  private addRoadMarks() {
    const middle = SIDEWALK + ROAD / 2;
    const paint = new THREE.MeshBasicMaterial({ color: 0xe8dca0 });
    const dashes: [number, number, number, number][] = [];
    for (let x = -middle; x < this.columns + middle; x++) dashes.push([x + 0.25, -middle - 0.03, 0.5, 0.06], [x + 0.25, this.rows + middle - 0.03, 0.5, 0.06]);
    for (let y = -middle; y < this.rows + middle; y++) dashes.push([-middle - 0.03, y + 0.25, 0.06, 0.5], [this.columns + middle - 0.03, y + 0.25, 0.06, 0.5]);
    const marks = new THREE.InstancedMesh(PLANE, paint, dashes.length);
    const matrix = new THREE.Matrix4();
    dashes.forEach(([x, y, width, height], index) => {
      marks.setMatrixAt(index, matrix.compose(new THREE.Vector3(x + width / 2, -0.008, y + height / 2), new THREE.Quaternion(), new THREE.Vector3(width, 1, height)));
    });
    this.group.add(marks);

    const lamps: THREE.Vector3[] = [];
    const lamp = SIDEWALK + ROAD + 0.5;
    for (let x = 0; x < this.columns; x += 8) lamps.push(new THREE.Vector3(x + 0.5, 0, -lamp), new THREE.Vector3(x + 4.5, 0, this.rows + lamp));
    for (let y = 0; y < this.rows; y += 8) lamps.push(new THREE.Vector3(-lamp, 0, y + 0.5), new THREE.Vector3(this.columns + lamp, 0, y + 4.5));
    const poles = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0x59625e }), lamps.length);
    const heads = new THREE.InstancedMesh(BOX, new THREE.MeshBasicMaterial({ color: 0xffe6a0 }), lamps.length);
    lamps.forEach((position, index) => {
      poles.setMatrixAt(index, matrix.compose(position.clone().setY(0.6), new THREE.Quaternion(), new THREE.Vector3(0.08, 1.2, 0.08)));
      heads.setMatrixAt(index, matrix.compose(position.clone().setY(1.22), new THREE.Quaternion(), new THREE.Vector3(0.22, 0.08, 0.22)));
    });
    poles.castShadow = true;
    this.group.add(poles, heads);
  }

  /** Redraws what changed: the season of every field, and the fields of the parcels not owned. Returns whether it did. */
  update(world: World): boolean {
    const season = seasonOf(world);
    const seasonChanged = season !== this.season;
    if (seasonChanged) {
      this.season = season;
      this.drawOuter(season);
    }
    if (seasonChanged || world.parcels !== this.parcels) {
      this.parcels = world.parcels;
      this.drawFields(world.parcels, season);
      return true;
    }
    return false;
  }

  /** Grass and trees around the road. */
  private drawOuter(season: Season) {
    clear(this.seasonal);
    const ring = RING_TILES;
    const edge = SIDEWALK + ROAD;
    const width = this.columns + 2 * ring;
    const height = this.rows + 2 * ring;
    const grass = tiled(this.assets.grass[season], width, height, 2);
    this.seasonal.add(plate(grass, -ring, -ring, width, height, -0.02));
    this.seasonal.userData.materials = [grass];
    const spots: [number, number, number][] = [];
    for (let y = -ring; y < this.rows + ring; y++) {
      for (let x = -ring; x < this.columns + ring; x++) {
        const outside = Math.max(-x - 1, -y - 1, x - this.columns, y - this.rows);
        if (outside < edge + 1) continue;
        const decor = decorAt(x, y);
        if (decor !== null) spots.push([x, y, decor]);
      }
    }
    this.seasonal.add(...trees(spots, season));
  }

  /** Fields and trees on every parcel not owned; the outer wall where the factory meets them. */
  private drawFields(owned: readonly number[], season: Season) {
    clear(this.fields);
    const spots: [number, number, number][] = [];
    const wall = new THREE.MeshLambertMaterial({ color: 0x4b5853 });
    const glass = new THREE.MeshLambertMaterial({ color: 0x9fd3e6, emissive: 0x1d3a44 });
    this.fields.userData.materials = [wall, glass];
    for (let parcel = 0; parcel < LAND.gridColumns * LAND.gridRows; parcel++) {
      const { x, y, width, height } = parcelBounds(parcel);
      if (owned.includes(parcel)) {
        this.addFacade(parcel, owned, wall, glass);
        continue;
      }
      const grass = tiled(this.assets.grass[season], width, height, 2);
      (this.fields.userData.materials as THREE.Material[]).push(grass);
      this.fields.add(plate(grass, x, y, width, height, 0.004));
      for (let row = y; row < y + height; row++) {
        for (let column = x; column < x + width; column++) {
          const decor = decorAt(column, row);
          if (decor !== null) spots.push([column, row, decor]);
        }
      }
    }
    this.fields.add(...trees(spots, season));
  }

  /** Low concrete wall with windows on each side of an owned parcel that faces a parcel not owned. */
  private addFacade(parcel: number, owned: readonly number[], wall: THREE.Material, glass: THREE.Material) {
    const { x, y, width, height } = parcelBounds(parcel);
    const column = parcel % LAND.gridColumns;
    const row = Math.floor(parcel / LAND.gridColumns);
    const open = (dx: number, dy: number) => {
      const nx = column + dx;
      const ny = row + dy;
      return nx >= 0 && ny >= 0 && nx < LAND.gridColumns && ny < LAND.gridRows && !owned.includes(ny * LAND.gridColumns + nx);
    };
    const thickness = 0.4;
    const tall = 0.9;
    const segment = (left: number, top: number, w: number, h: number) => {
      const block = new THREE.Mesh(BOX, wall);
      block.scale.set(w, tall, h);
      block.position.set(left + w / 2, tall / 2, top + h / 2);
      block.castShadow = true;
      block.receiveShadow = true;
      this.fields.add(block);
      // A window every two tiles, on the side facing the field.
      const horizontal = w > h;
      const length = horizontal ? w : h;
      for (let step = 1; step < length - 0.5; step += 2) {
        const pane = new THREE.Mesh(BOX, glass);
        pane.scale.set(horizontal ? 0.4 : thickness + 0.02, 0.35, horizontal ? thickness + 0.02 : 0.4);
        pane.position.set(horizontal ? left + step : left + w / 2, 0.5, horizontal ? top + h / 2 : top + step);
        this.fields.add(pane);
      }
    };
    // The wall stands on the field side, so it never covers a building.
    if (open(0, -1)) segment(x, y - thickness, width, thickness);
    if (open(0, 1)) segment(x, y + height, width, thickness);
    if (open(-1, 0)) segment(x - thickness, y, thickness, height);
    if (open(1, 0)) segment(x + width, y, thickness, height);
  }
}

/** Trees, pines, bushes and rocks as instanced shapes, a few per kind. */
function trees(spots: readonly [number, number, number][], season: Season): THREE.Object3D[] {
  const colors = FOLIAGE[season];
  const kinds: { decor: number[]; geometry: THREE.BufferGeometry; color: number; scale: [number, number, number]; y: number }[] = [
    { decor: [0], geometry: new THREE.IcosahedronGeometry(0.5, 0), color: colors.tree, scale: [1, 1.1, 1], y: 1.05 },
    { decor: [1], geometry: new THREE.ConeGeometry(0.42, 1.3, 6), color: colors.pine, scale: [1, 1, 1], y: 0.95 },
    { decor: [2], geometry: new THREE.IcosahedronGeometry(0.32, 0), color: colors.bush, scale: [1, 0.7, 1], y: 0.22 },
    { decor: [4], geometry: new THREE.DodecahedronGeometry(0.25, 0), color: 0x8a8f8a, scale: [1, 0.6, 1], y: 0.12 },
  ];
  const trunks = spots.filter(([, , decor]) => decor === 0 || decor === 1);
  const objects: THREE.Object3D[] = [];
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  for (const kind of kinds) {
    const placed = spots.filter(([, , decor]) => kind.decor.includes(decor));
    if (placed.length === 0) continue;
    const mesh = new THREE.InstancedMesh(kind.geometry, new THREE.MeshLambertMaterial({ color: kind.color, flatShading: true }), placed.length);
    placed.forEach(([x, y], index) => {
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 7 + y * 13) % 6);
      mesh.setMatrixAt(index, matrix.compose(new THREE.Vector3(x + 0.5, kind.y, y + 0.5), quaternion, new THREE.Vector3(...kind.scale)));
    });
    mesh.castShadow = true;
    objects.push(mesh);
  }
  if (trunks.length > 0) {
    const mesh = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0x6b4a2e }), trunks.length);
    trunks.forEach(([x, y], index) => mesh.setMatrixAt(index, matrix.compose(new THREE.Vector3(x + 0.5, 0.3, y + 0.5), new THREE.Quaternion(), new THREE.Vector3(0.12, 0.6, 0.12))));
    mesh.castShadow = true;
    objects.push(mesh);
  }
  return objects;
}

/** Removes and frees what a group of scenery owns. */
function clear(group: THREE.Group) {
  for (const child of [...group.children]) {
    group.remove(child);
    if (child instanceof THREE.InstancedMesh) {
      if (child.geometry !== BOX && child.geometry !== PLANE) child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      child.dispose();
    }
  }
  for (const material of (group.userData.materials as THREE.Material[] | undefined) ?? []) {
    (material as THREE.MeshLambertMaterial).map?.dispose();
    material.dispose();
  }
  group.userData.materials = [];
}
