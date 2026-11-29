import { ITEM_TYPES, MACHINE_TYPES } from '@silicon-empire/game-data';
import * as THREE from 'three';
import { FLOOR_ART } from '../../art/floors';
import { ITEM_ART } from '../../art/items';
import { BELT_ART, BELT_FRAMES, MACHINE_ART } from '../../art/machines';
import asphaltArt from '../../art/scenery/asphalt.png';
import grassAutumnArt from '../../art/scenery/grass-autumn.png';
import grassSpringArt from '../../art/scenery/grass-spring.png';
import grassSummerArt from '../../art/scenery/grass-summer.png';
import grassWinterArt from '../../art/scenery/grass-winter.png';
import sidewalkArt from '../../art/scenery/sidewalk.png';
import type { ConveyorType, FloorType, ItemType, MachineType } from '@silicon-empire/game-data';
import type { Season } from '../landscape';

export type PaintedFloor = Exclude<FloorType, 'concrete'>;

/** Textures and colours of the workshop's 3D view, all loaded before the first frame. */
export interface SceneAssets {
  readonly machines: Readonly<Record<MachineType, THREE.Texture>>;
  /** Mean colour of each building's art, for the sides of its block. */
  readonly machineColors: Readonly<Record<MachineType, THREE.Color>>;
  readonly items: Readonly<Record<ItemType, THREE.Texture>>;
  /** Belt prints: one texture per tier and shape, its offset scrolled to animate every belt at once. */
  readonly belts: Readonly<Record<ConveyorType, { readonly straight: THREE.Texture; readonly turn: THREE.Texture }>>;
  readonly floors: Readonly<Record<PaintedFloor, THREE.Texture>>;
  readonly grass: Readonly<Record<Season, THREE.Texture>>;
  readonly asphalt: THREE.Texture;
  readonly sidewalk: THREE.Texture;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Image illisible : ${url}`));
    image.src = url;
  });
}

/** Pixel art stays sharp when it is magnified. */
export function pixelTexture(source: TexImageSource | HTMLCanvasElement, repeat = false): THREE.Texture {
  const texture = source instanceof HTMLCanvasElement ? new THREE.CanvasTexture(source) : new THREE.Texture(source as HTMLImageElement);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Mean colour of the opaque pixels of an image, darkened a little for a block's sides. */
function meanColor(image: HTMLImageElement): THREE.Color {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(image.width, 32);
  canvas.height = Math.min(image.height, 32);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return new THREE.Color(0x5a6460);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let red = 0, green = 0, blue = 0, count = 0;
  for (let index = 0; index < data.length; index += 4) {
    if ((data[index + 3] ?? 0) < 128) continue;
    red += data[index] ?? 0;
    green += data[index + 1] ?? 0;
    blue += data[index + 2] ?? 0;
    count++;
  }
  if (count === 0) return new THREE.Color(0x5a6460);
  return new THREE.Color().setRGB(red / count / 255 * 0.8, green / count / 255 * 0.8, blue / count / 255 * 0.8, THREE.SRGBColorSpace);
}

function beltTexture(image: HTMLImageElement): THREE.Texture {
  const texture = pixelTexture(image);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(1 / BELT_FRAMES, 1);
  return texture;
}

export async function loadSceneAssets(): Promise<SceneAssets> {
  const machineImages = await Promise.all(MACHINE_TYPES.map(type => loadImage(MACHINE_ART[type])));
  const itemImages = await Promise.all(ITEM_TYPES.map(item => loadImage(ITEM_ART[item])));
  const beltTypes = Object.keys(BELT_ART) as ConveyorType[];
  const beltImages = await Promise.all(beltTypes.map(type => Promise.all([loadImage(BELT_ART[type].straight), loadImage(BELT_ART[type].turn)])));
  const floorTypes = Object.keys(FLOOR_ART) as PaintedFloor[];
  const floorImages = await Promise.all(floorTypes.map(floor => loadImage(FLOOR_ART[floor])));
  const seasons: Record<Season, string> = { winter: grassWinterArt, spring: grassSpringArt, summer: grassSummerArt, autumn: grassAutumnArt };
  const grassImages = await Promise.all(Object.values(seasons).map(loadImage));
  const [asphalt, sidewalk] = await Promise.all([loadImage(asphaltArt), loadImage(sidewalkArt)]);
  const byKey = <K extends string, V>(keys: readonly K[], values: readonly V[]) =>
    Object.fromEntries(keys.map((key, index) => [key, values[index]])) as Record<K, V>;
  return {
    machines: byKey(MACHINE_TYPES, machineImages.map(image => pixelTexture(image))),
    machineColors: byKey(MACHINE_TYPES, machineImages.map(meanColor)),
    items: byKey(ITEM_TYPES, itemImages.map(image => pixelTexture(image))),
    belts: byKey(beltTypes, beltImages.map(([straight, turn]) => ({ straight: beltTexture(straight), turn: beltTexture(turn) }))),
    floors: byKey(floorTypes, floorImages.map(image => pixelTexture(image))),
    grass: byKey(Object.keys(seasons) as Season[], grassImages.map(image => pixelTexture(image, true))),
    asphalt: pixelTexture(asphalt, true),
    sidewalk: pixelTexture(sidewalk, true),
  };
}

/** Text drawn on a canvas, shown as a sprite that always faces the camera; `height` in tiles. */
export function textSprite(text: string, { color = '#bde778', height = 1.4, background = 'rgba(16, 22, 21, 0.82)' } = {}): THREE.Sprite {
  const lines = text.split('\n');
  const size = 48;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return new THREE.Sprite();
  context.font = `700 ${size}px Inter, system-ui, sans-serif`;
  const width = Math.ceil(Math.max(...lines.map(line => context.measureText(line).width))) + 40;
  canvas.width = width;
  canvas.height = lines.length * size * 1.25 + 24;
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `700 ${size}px Inter, system-ui, sans-serif`;
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  lines.forEach((line, index) => context.fillText(line, canvas.width / 2, 12 + index * size * 1.25));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(height * canvas.width / canvas.height, height, 1);
  return sprite;
}

/** Frees what a label sprite owns: its material and canvas texture. */
export function disposeSprite(sprite: THREE.Sprite) {
  sprite.material.map?.dispose();
  sprite.material.dispose();
}

/**
 * Whether WebGL runs on a software renderer (no graphics card, as in some virtual machines): the view then
 * drops shadows and antialiasing to stay fluid.
 */
export function softwareRenderer(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|softpipe/i.test(name);
  } catch {
    return true;
  }
}
