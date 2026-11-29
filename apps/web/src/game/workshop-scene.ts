import { CONVEYOR, CONVEYOR_SPEEDS, LAND, POWER_SOURCES, STORAGE_UNITS, TIME, isBelt, isConveyor, isLineType, recipeOf } from '@silicon-empire/game-data';
import {
  checkBuild, checkCables, checkPipes, checkMove, depositsOf, checkFloor, checkLine, fitsMap, siteOf, siteView, footprintOf, linksOf, machineAt, neighbour, portsOf, previewTarget, productionStatus,
  ownedBounds, parcelBounds, parcelForSale, parcelPrice, powerOf, roomsOf, isPlant, powerUse, machineRecipe as machineRecipeOf,
} from '@silicon-empire/simulation';
import * as THREE from 'three';
import { BELT_FRAMES, BELT_PERIOD } from '../art/machines';
import { currentTranslator } from '../i18n';
import { buildsUpstairs, floorOf, isBuildTool, isCableTool, isDrawTool, isPipeTool, lays, machinesIn } from './controls';
import { RING_TILES } from './landscape';
import { disposeSprite, loadSceneAssets, softwareRenderer, textSprite } from './scene3d/assets';
import { BOX, BuildingMaterials, PLANE, UPPER_Y, buildingMesh, heightOf } from './scene3d/buildings';
import { CameraRig, MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from './scene3d/camera';
import { Scenery } from './scene3d/scenery';
import type { CableTool, DataView, WorkshopControls } from './controls';
import type { ConveyorType, DepositKind, Direction, FloorType, ItemType, RegionId, RoomType } from '@silicon-empire/game-data';
import type { Footprint, Machine, Simulation, Tile, World, WorldPort } from '@silicon-empire/simulation';
import type { PaintedFloor, SceneAssets } from './scene3d/assets';
import type { ScreenPoint } from './scene3d/camera';

export { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP };

const UP = ['w', 'z', 'arrowup'];
const LEFT = ['a', 'q', 'arrowleft'];
const DOWN = ['s', 'arrowdown'];
const RIGHT = ['d', 'arrowright'];
const MOVE_KEYS = new Set([...UP, ...LEFT, ...DOWN, ...RIGHT, ' ']);
/** Height of the belts' surface, where units travel. */
const BELT_TOP = 0.12;

const PORT_COLORS = { input: 0xbde778, output: 0xf0b24a, reject: 0xff8267 } as const;
const FLOOR_COLORS: Record<FloorType, number> = { concrete: 0x859c8e, tiles: 0xb0b4ac, wood: 0x80583a, clean: 0xcedee4 };
const ROOM_COLORS: Record<RoomType, number> = { 'clean-room': 0x8cc8ff, office: 0xf0b24a, 'break-room': 0x7fd1b9, empty: 0x859c8e };
const DEPOSIT_COLORS: Readonly<Record<DepositKind, number>> = {
  'copper-ore': 0xd08a5a, 'quartz-sand': 0xe6dcb8, 'iron-ore': 0x9a6f62, coal: 0x3a3a3e,
  water: 0x4a96d2, oil: 0x2c241e, 'gas-field': 0xb4c8e6, 'gas-well': 0x8ea8cc, geyser: 0xe8eef0,
};

/** A position on the map in tiles, on the ground or the upper level. */
interface MapPoint { x: number; y: number; up: boolean }

/**
 * Direction in which units enter a conveyor. A conveyor fed only from one side turns:
 * units come in through that side and leave through the front.
 */
function entryDirection(world: World, conveyor: Machine): Direction {
  const feeds = linksOf(world).feeds.get(conveyor.id) ?? [];
  const [first] = feeds;
  if (first === undefined || feeds.includes(conveyor.rotation) || feeds.some(feed => feed !== first)) return conveyor.rotation;
  return first === (conveyor.rotation + 2) % 4 ? conveyor.rotation : first;
}

/** Map position of every unit on a belt or held by a splitter or merger, by unit id. */
function unitPositions(world: World): Map<number, MapPoint> {
  const positions = new Map<number, MapPoint>();
  const machines = new Map(world.machines.map(machine => [String(machine.id), machine]));
  for (const [id, belt] of Object.entries(world.belts)) {
    const conveyor = machines.get(id);
    if (!conveyor) continue;
    const exit = neighbour({ x: 0, y: 0 }, conveyor.rotation);
    const entry = neighbour({ x: 0, y: 0 }, entryDirection(world, conveyor));
    for (const unit of belt) {
      // First half: from the entry edge to the centre. Second half: from the centre to the exit edge.
      const along = unit.position / CONVEYOR.lengthUnits - 0.5;
      const direction = along < 0 ? entry : exit;
      positions.set(unit.id, { x: conveyor.x + 0.5 + direction.x * along, y: conveyor.y + 0.5 + direction.y * along, up: conveyor.elevated === true });
    }
  }
  for (const [id, router] of Object.entries(world.routers)) {
    const machine = machines.get(id);
    if (machine && router.held) positions.set(router.held.id, { x: machine.x + 0.5, y: machine.y + 0.5, up: false });
  }
  return positions;
}

interface PointerGesture {
  id: number;
  start: ScreenPoint;
  previous: ScreenPoint;
  pan: boolean;
  click: boolean;
  moved: boolean;
  /** Left drag with the conveyor tool draws a line. */
  drawing: boolean;
  /** Rectangle selection with the demolition tool. */
  area: boolean;
}

/** Keeps a material or geometry made for one drawing of a layer, freed when the layer is emptied. */
function own<T extends THREE.Material | THREE.BufferGeometry>(group: THREE.Group, resource: T): T {
  ((group.userData.owned ??= []) as (THREE.Material | THREE.BufferGeometry)[]).push(resource);
  return resource;
}

/** Removes every child of a group, freeing the label sprites and the resources it held. */
function empty(group: THREE.Group) {
  for (const resource of (group.userData.owned ?? []) as (THREE.Material | THREE.BufferGeometry)[]) resource.dispose();
  group.userData.owned = [];
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse(node => {
      if (node instanceof THREE.Sprite && node.userData.label) disposeSprite(node);
      if (node instanceof THREE.InstancedMesh) node.dispose();
    });
  }
}

/**
 * The workshop in real-time 3D (v0.32.0): an isometric view that turns by quarter turns, or a top view
 * with the same scale and controls as the former 2D map. The simulation stays the only source of truth:
 * the scene redraws the layout after each command and moves the units between ticks.
 */
export class WorkshopScene {
  private readonly input = new AbortController();
  private readonly keys = new Set<string>();
  private readonly rig = new CameraRig();
  private readonly scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer | null = null;
  private assets: SceneAssets | null = null;
  private materials: BuildingMaterials | null = null;
  private scenery: Scenery | null = null;
  private readonly sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
  /** Something changed since the last frame drawn: the next animation frame draws one. */
  private dirty = true;
  private readonly layers = {
    layout: new THREE.Group(), floors: new THREE.Group(), rooms: new THREE.Group(), cables: new THREE.Group(), pipes: new THREE.Group(),
    deposits: new THREE.Group(), land: new THREE.Group(), marks: new THREE.Group(), lights: new THREE.Group(), units: new THREE.Group(),
    preview: new THREE.Group(), data: new THREE.Group(),
  };
  private hoverPoint: ScreenPoint | null = null;
  private gesture: PointerGesture | null = null;
  private ready = false;
  private frame = 0;
  private lastTime = 0;
  private drawnMachines: readonly Machine[] | null = null;
  private drawnFloors: World['floors'] | null = null;
  private drawnParcels: World['parcels'] | null = null;
  private drawnCables: World['cables'] | null = null;
  private drawnPipes: World['pipes'] | null = null;
  private drawnDeposits: string | null = null;
  private drawnDataView: DataView | null = null;
  private lastArea = '';
  private litWorld: World | null = null;
  private beltScroll: Record<ConveyorType, number> = { conveyor: 0, 'conveyor-fast': 0, 'conveyor-express': 0 };
  private readonly unitSprites = new Map<number, THREE.Sprite>();
  private readonly itemMaterials = new Map<ItemType, THREE.SpriteMaterial>();
  private readonly overlayMaterials = new Map<string, THREE.Material>();
  private readonly edges = new THREE.EdgesGeometry(PLANE);
  private readonly cone = new THREE.ConeGeometry(0.13, 0.26, 8).rotateZ(-Math.PI / 2);
  private positionCache = new WeakMap<World, Map<number, MapPoint>>();
  private viewCache: { source: World; site: RegionId | null; view: World } | null = null;
  private previousCache: { source: World; site: RegionId | null; view: World } | null = null;
  private unsubscribe: (() => void)[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    private readonly simulation: Simulation,
    private readonly controls: WorkshopControls,
    private readonly onReady: () => void,
  ) {
    this.scene.background = new THREE.Color(0xd7e9f2);
    this.scene.add(new THREE.HemisphereLight(0xeef6ff, 0x4a5a50, 2.4));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target, ...Object.values(this.layers));
  }

  /** The world shown on the map: the home workshop, or the view of the chosen site, reused while unchanged. */
  private world(): World {
    this.viewCache = this.viewOf(this.simulation.getSnapshot(), this.viewCache);
    return this.viewCache.view;
  }

  private previousWorld(): World {
    this.previousCache = this.viewOf(this.simulation.getPrevious(), this.previousCache);
    return this.previousCache.view;
  }

  private viewOf(source: World, cache: { source: World; site: RegionId | null; view: World } | null) {
    const site = this.controls.store.getState().site;
    if (cache && cache.source === source && cache.site === site) return cache;
    return { source, site, view: site && siteOf(source, site) ? siteView(source, site) : source };
  }

  /** Creates the canvas in `parent`, loads the art, then draws and starts the render loop. */
  async mount(parent: HTMLElement) {
    const software = softwareRenderer();
    const renderer = new THREE.WebGLRenderer({ antialias: !software, preserveDrawingBuffer: true });
    renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !software;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;
    parent.append(renderer.domElement);
    this.resize(parent);
    this.resizeObserver = new ResizeObserver(() => this.resize(parent));
    this.resizeObserver.observe(parent);
    const assets = await loadSceneAssets();
    if (this.input.signal.aborted) return;
    this.assets = assets;
    this.materials = new BuildingMaterials(assets);
    const world = this.world();
    this.scenery = new Scenery(assets, world.columns, world.rows);
    this.scene.add(this.scenery.group);
    this.ready = true;
    this.syncView();
    this.resetView();
    this.drawEquipment(world);
    this.drawPreview();
    this.bindInput(renderer.domElement);
    this.unsubscribe.push(
      this.simulation.subscribe(cause => {
        if (cause !== 'command') return;
        this.drawEquipment(this.world());
        this.drawPreview();
      }),
      this.controls.store.subscribe((state, previous) => {
        if (state.site !== previous.site) {
          // Another site: redraw everything for its layout and centre on its land.
          this.drawnMachines = this.drawnFloors = this.drawnParcels = this.drawnCables = this.drawnPipes = null;
          this.drawnDeposits = null;
          this.drawEquipment(this.world());
          this.resetView();
        }
        if (state.topView !== previous.topView || state.viewTurn !== previous.viewTurn) this.syncView();
        if (state.dataView !== previous.dataView) this.drawLights();
        // A panel asked to show a machine: centre the map on it.
        if (state.focus && state.focus !== previous.focus) {
          this.rig.target.set(state.focus.x, 0, state.focus.y);
          this.syncCamera();
        }
        if (state.hover !== previous.hover || state.tool !== previous.tool || state.line !== previous.line ||
            state.rotation !== previous.rotation || state.selectedId !== previous.selectedId ||
            state.selectedParcel !== previous.selectedParcel || state.area !== previous.area ||
            state.moving !== previous.moving || state.demolition !== previous.demolition || state.upper !== previous.upper) {
          this.drawPreview();
        }
      }),
    );
    const loop = (time: number) => {
      this.frame = requestAnimationFrame(loop);
      this.update(time);
    };
    this.frame = requestAnimationFrame(loop);
    this.onReady();
  }

  dispose() {
    this.ready = false;
    this.input.abort();
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    for (const stop of this.unsubscribe) stop();
    for (const layer of Object.values(this.layers)) empty(layer);
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }

  get canvas(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  private resize(parent: HTMLElement) {
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    this.renderer?.setSize(width, height);
    this.rig.resize(width, height);
    this.dirty = true;
    if (this.ready) this.syncCamera();
  }

  private update(time: number) {
    const delta = this.lastTime ? Math.min(time - this.lastTime, 50) : 16;
    this.lastTime = time;
    const world = this.world();
    if (this.scenery?.update(world)) this.dirty = true;
    this.drawUnits();
    this.drawLights();
    this.scrollBelts(delta);
    const hasKey = (keys: string[]) => Number(keys.some(key => this.keys.has(key)));
    const x = hasKey(RIGHT) - hasKey(LEFT);
    const y = hasKey(DOWN) - hasKey(UP);
    if (x !== 0 || y !== 0) {
      const speed = 580 * delta / 1000 / Math.hypot(x, y);
      this.rig.panPixels(x * speed, y * speed);
      this.syncCamera();
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.renderer?.render(this.scene, this.rig.camera);
  }

  /** View mode and quarter turn from the interface. */
  private syncView() {
    const { topView, viewTurn } = this.controls.store.getState();
    this.rig.top = topView;
    this.rig.turn = viewTurn;
    this.syncCamera();
  }

  resetView() {
    if (!this.ready) return;
    // Centre on the owned land, not on the whole map.
    const { x, y, width, height } = ownedBounds(this.world());
    this.rig.target.set(x + width / 2, 0, y + height / 2);
    this.rig.setZoom(1);
    this.controls.store.setState({ zoom: 1 });
    this.syncCamera();
  }

  zoomBy(factor: number, point?: ScreenPoint) {
    if (!this.ready) return;
    const anchor = point ?? { x: this.rig.width / 2, y: this.rig.height / 2 };
    const before = this.rig.groundAt(anchor);
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.rig.zoom * factor));
    if (zoom === this.rig.zoom) return;
    this.rig.setZoom(zoom);
    this.rig.update();
    const after = this.rig.groundAt(anchor);
    this.rig.target.add(before.sub(after));
    this.controls.store.setState({ zoom });
    this.syncCamera();
  }

  private syncCamera() {
    this.dirty = true;
    const { columns, rows } = this.world();
    this.rig.clamp(columns, rows, RING_TILES);
    this.rig.update();
    // The sun follows the view so that its shadows cover what the screen shows.
    const reach = Math.max(this.rig.width, this.rig.height) / (32 * this.rig.zoom);
    const shadow = this.sun.shadow.camera;
    shadow.left = shadow.bottom = -reach;
    shadow.right = shadow.top = reach;
    shadow.near = 1;
    shadow.far = 200;
    shadow.updateProjectionMatrix();
    this.sun.target.position.copy(this.rig.target);
    this.sun.position.copy(this.rig.target).add(new THREE.Vector3(-30, 60, -18));
    this.publishArea();
    this.updateAim(this.hoverPoint);
  }

  /** Ground corners of the screen for the minimap, published only when they move by a tenth of a tile. */
  private publishArea() {
    const corners = [[0, 0], [this.rig.width, 0], [this.rig.width, this.rig.height], [0, this.rig.height]]
      .map(([x, y]) => this.rig.groundAt({ x: x ?? 0, y: y ?? 0 }))
      .map(point => ({ x: Math.round(point.x * 10) / 10, y: Math.round(point.z * 10) / 10 }));
    const key = corners.map(({ x, y }) => `${x},${y}`).join(';');
    if (key === this.lastArea) return;
    this.lastArea = key;
    this.controls.store.setState({ viewArea: corners });
  }

  /** Tile under a screen point, on the upper level while it is the one being built on. */
  private tileAt(point: ScreenPoint): Tile {
    const level = this.controls.store.getState().upper ? UPPER_Y : 0;
    const ground = this.rig.groundAt(point, level);
    return { x: Math.floor(ground.x), y: Math.floor(ground.z) };
  }

  private updateAim(point: ScreenPoint | null) {
    this.hoverPoint = point;
    this.controls.aimAt(point ? this.tileAt(point) : null);
  }

  private panBy(x: number, y: number) {
    this.rig.panPixels(x, y);
    this.syncCamera();
  }

  private canvasPoint(canvas: HTMLCanvasElement, event: MouseEvent): ScreenPoint {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * this.rig.width / bounds.width,
      y: (event.clientY - bounds.top) * this.rig.height / bounds.height,
    };
  }

  private bindInput(canvas: HTMLCanvasElement) {
    const options = { signal: this.input.signal };
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'region');
    canvas.setAttribute('aria-label', currentTranslator().t.viewport.grid);
    canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      const point = this.canvasPoint(canvas, event);
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1;
      const amount = Math.min(160, Math.max(-160, event.deltaY * unit));
      this.hoverPoint = point;
      this.zoomBy(Math.exp(-amount / 550), point);
      this.updateAim(point);
    }, { ...options, passive: false });
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || this.gesture || event.button > 2) return;
      const point = this.canvasPoint(canvas, event);
      const click = event.button === 0 && !this.keys.has(' ');
      const { tool } = this.controls.store.getState();
      const drawing = click && event.pointerType !== 'touch' && isDrawTool(tool);
      const area = click && event.pointerType !== 'touch' && tool === 'demolish';
      this.gesture = { id: event.pointerId, start: point, previous: point, pan: !click || event.pointerType === 'touch', click, moved: false, drawing, area };
      if (drawing) this.controls.startLine(this.tileAt(point));
      if (area) this.controls.startArea(this.tileAt(point));
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      this.updateAim(point);
      event.preventDefault();
    }, options);
    canvas.addEventListener('pointermove', event => {
      if (!event.isPrimary) return;
      const point = this.canvasPoint(canvas, event);
      const gesture = this.gesture;
      if (gesture?.id === event.pointerId) {
        gesture.moved ||= Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) >= 4;
        if (gesture.pan && gesture.moved) {
          canvas.classList.add('is-dragging');
          this.hoverPoint = null;
          this.panBy(gesture.previous.x - point.x, gesture.previous.y - point.y);
          gesture.previous = point;
          return;
        }
        if (gesture.drawing) this.controls.extendLine(this.tileAt(point));
        if (gesture.area) this.controls.extendArea(this.tileAt(point));
      }
      this.updateAim(point);
    }, options);
    canvas.addEventListener('pointerup', event => {
      const gesture = this.gesture;
      if (gesture?.id !== event.pointerId) return;
      const point = this.canvasPoint(canvas, event);
      const inCanvas = point.x >= 0 && point.y >= 0 && point.x < this.rig.width && point.y < this.rig.height;
      this.gesture = null;
      canvas.classList.remove('is-dragging');
      const drewLine = gesture.drawing && this.controls.finishLine();
      // A drag inside one tile still demolishes the building under the cursor.
      const selectedArea = gesture.area && this.controls.finishArea();
      if (!drewLine && !selectedArea && gesture.click && (!gesture.moved || gesture.area) && inCanvas) {
        this.controls.activateTile(this.tileAt(point));
      }
      this.updateAim(inCanvas && event.pointerType !== 'touch' ? point : null);
    }, options);
    const cancelGesture = () => {
      if (!this.gesture) return;
      this.gesture = null;
      this.controls.cancelLine();
      this.controls.store.setState({ area: null });
      canvas.classList.remove('is-dragging');
      this.updateAim(null);
    };
    canvas.addEventListener('pointercancel', cancelGesture, options);
    canvas.addEventListener('lostpointercapture', cancelGesture, options);
    canvas.addEventListener('pointerleave', () => { this.updateAim(null); }, options);
    window.addEventListener('keydown', event => {
      const key = event.key.toLowerCase();
      if (!MOVE_KEYS.has(key) || event.altKey || event.metaKey || event.ctrlKey) return;
      if (document.querySelector('dialog[open]')) return;
      if ((key === ' ' || key.startsWith('arrow')) && event.target !== canvas) return;
      event.preventDefault();
      this.keys.add(key);
    }, options);
    window.addEventListener('keyup', event => { this.keys.delete(event.key.toLowerCase()); }, options);
    canvas.addEventListener('blur', () => this.keys.clear(), options);
    window.addEventListener('blur', () => this.keys.clear(), options);
  }

  /** Cables as yellow strips between neighbouring tiles; grey on networks without power. */
  private drawCables(world: World) {
    if (world.cables === this.drawnCables && world.machines === this.drawnMachines) return;
    this.drawnCables = world.cables;
    empty(this.layers.cables);
    const { networks, machineNetwork } = powerOf(world);
    const live = networks.some(network => network.supplyKw > 0) && machineNetwork.size > 0;
    this.addNetwork(this.layers.cables, world, world.cables, live ? 0xf2ce48 : 0x8d948c, 0.07, 0.03);
  }

  /** Pipes under the buildings: blue tubes between neighbouring pipe tiles, a flange on each tile. */
  private drawPipes(world: World) {
    if (world.pipes === this.drawnPipes) return;
    this.drawnPipes = world.pipes;
    empty(this.layers.pipes);
    this.addNetwork(this.layers.pipes, world, world.pipes ?? [], 0x4a96d2, 0.16, 0.09);
  }

  /** Segments between neighbouring tiles of a network, and a node on each tile. */
  private addNetwork(layer: THREE.Group, world: World, tiles: readonly number[], color: number, thickness: number, level: number) {
    if (tiles.length === 0) return;
    const set = new Set(tiles);
    const segments: THREE.Matrix4[] = [];
    for (const tile of tiles) {
      const x = tile % world.columns + 0.5;
      const y = Math.floor(tile / world.columns) + 0.5;
      if (tile % world.columns < world.columns - 1 && set.has(tile + 1)) {
        segments.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.5, level, y), new THREE.Quaternion(), new THREE.Vector3(1, thickness, thickness)));
      }
      if (set.has(tile + world.columns)) {
        segments.push(new THREE.Matrix4().compose(new THREE.Vector3(x, level, y + 0.5), new THREE.Quaternion(), new THREE.Vector3(thickness, thickness, 1)));
      }
    }
    const material = own(layer, new THREE.MeshLambertMaterial({ color }));
    if (segments.length > 0) {
      const mesh = new THREE.InstancedMesh(BOX, material, segments.length);
      segments.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      layer.add(mesh);
    }
    const nodes = new THREE.InstancedMesh(BOX, own(layer, new THREE.MeshLambertMaterial({ color: 0x9aa6b0 })), tiles.length);
    tiles.forEach((tile, index) => nodes.setMatrixAt(index, new THREE.Matrix4().compose(
      new THREE.Vector3(tile % world.columns + 0.5, level, Math.floor(tile / world.columns) + 0.5), new THREE.Quaternion(),
      new THREE.Vector3(thickness * 1.8, thickness * 1.4, thickness * 1.8),
    )));
    layer.add(nodes);
  }

  /** Light veil over the parcels not owned yet; parcels for sale show a frame and their price. */
  private drawLand(world: World) {
    if (world.parcels === this.drawnParcels) return;
    this.drawnParcels = world.parcels;
    empty(this.layers.land);
    const { t, money } = currentTranslator();
    const price = money(parcelPrice(world));
    for (let parcel = 0; parcel < LAND.gridColumns * LAND.gridRows; parcel++) {
      if (world.parcels.includes(parcel)) continue;
      const bounds = parcelBounds(parcel);
      this.layers.land.add(this.overlay(bounds, 0x0b100f, 0.35, 0.03, false));
      if (!parcelForSale(world, parcel)) continue;
      this.layers.land.add(this.overlay({ ...bounds, x: bounds.x + 0.1, y: bounds.y + 0.1, width: bounds.width - 0.2, height: bounds.height - 0.2 }, 0xbde778, 0, 0.04, true));
      const label = textSprite(`${t.land.forSale}\n${price}`, { height: 3.2 });
      label.userData.label = true;
      label.position.set(bounds.x + bounds.width / 2, 2, bounds.y + bounds.height / 2);
      this.layers.land.add(label);
    }
  }

  /** Painted floors under the buildings, then a tint and a name for each room. */
  private drawFloorsAndRooms(world: World) {
    if (world.floors !== this.drawnFloors && this.assets) {
      this.drawnFloors = world.floors;
      empty(this.layers.floors);
      const byType = new Map<PaintedFloor, number[]>();
      for (const [key, floor] of Object.entries(world.floors)) {
        byType.set(floor, [...byType.get(floor) ?? [], Number(key)]);
      }
      for (const [floor, tiles] of byType) {
        const mesh = new THREE.InstancedMesh(PLANE, own(this.layers.floors, new THREE.MeshLambertMaterial({ map: this.assets.floors[floor] })), tiles.length);
        tiles.forEach((tile, index) => mesh.setMatrixAt(index, new THREE.Matrix4().makeTranslation(tile % world.columns + 0.5, 0.004, Math.floor(tile / world.columns) + 0.5)));
        mesh.receiveShadow = true;
        this.layers.floors.add(mesh);
      }
    }
    empty(this.layers.rooms);
    const { t } = currentTranslator();
    for (const room of roomsOf(world).rooms) {
      let sumX = 0;
      let sumY = 0;
      const tint = new THREE.InstancedMesh(PLANE, this.overlayMaterial(ROOM_COLORS[room.type], 0.12), room.tiles.length);
      room.tiles.forEach((tile, index) => {
        const x = tile % world.columns;
        const y = Math.floor(tile / world.columns);
        sumX += x;
        sumY += y;
        tint.setMatrixAt(index, new THREE.Matrix4().makeTranslation(x + 0.5, 0.008, y + 0.5));
      });
      const label = textSprite(t.rooms.types[room.type], { color: '#e6eee8', height: 0.6 });
      label.userData.label = true;
      label.position.set(sumX / room.tiles.length + 0.5, 1.8, sumY / room.tiles.length + 0.5);
      this.layers.rooms.add(tint, label);
    }
  }

  /** Ore patches where an extractor can stand: rocks of the ore's colour, more of them on a richer deposit. */
  private drawDeposits(world: World) {
    const key = `${world.region ?? ''}:${world.plot ?? ''}`;
    if (key === this.drawnDeposits) return;
    this.drawnDeposits = key;
    empty(this.layers.deposits);
    const rocks = { poor: 3, normal: 5, rich: 7 } as const;
    const spots = [[0.4, 0.45, 0.28], [1.05, 0.3, 0.22], [0.7, 1.05, 0.34], [1.4, 1.25, 0.25], [0.3, 1.45, 0.2], [1.55, 0.7, 0.2], [1.0, 1.6, 0.22]] as const;
    const geometry = own(this.layers.deposits, new THREE.DodecahedronGeometry(1, 0));
    for (const deposit of depositsOf(world)) {
      this.layers.deposits.add(this.overlay({ x: deposit.x, y: deposit.y, width: 2, height: 2 }, 0x1b2520, 0.85, 0.006, false));
      const material = own(this.layers.deposits, new THREE.MeshLambertMaterial({ color: DEPOSIT_COLORS[deposit.ore], flatShading: true }));
      for (const [dx, dy, size] of spots.slice(0, rocks[deposit.purity])) {
        const rock = new THREE.Mesh(geometry, material);
        rock.scale.set(size, size * 0.6, size);
        rock.position.set(deposit.x + dx, size * 0.25, deposit.y + dy);
        rock.castShadow = true;
        this.layers.deposits.add(rock);
      }
    }
  }

  private drawEquipment(world: World) {
    if (!this.materials) return;
    this.dirty = true;
    this.drawLand(world);
    this.drawDeposits(world);
    this.drawCables(world);
    this.drawPipes(world);
    if (world.machines === this.drawnMachines && world.floors === this.drawnFloors) return;
    const layoutChanged = world.machines !== this.drawnMachines;
    this.drawFloorsAndRooms(world);
    if (!layoutChanged) return;
    this.drawnMachines = world.machines;
    empty(this.layers.layout);
    empty(this.layers.marks);
    this.litWorld = null;
    const links = linksOf(world);
    for (const machine of world.machines) {
      let belt;
      if (isConveyor(machine.type)) {
        const entry = entryDirection(world, machine);
        belt = { turn: entry !== machine.rotation, mirrored: entry === (machine.rotation + 3) % 4 };
      }
      const mesh = buildingMesh(this.materials, machine, { belt });
      mesh.userData.id = machine.id;
      this.layers.layout.add(mesh);
      // A belt that leads nowhere; for a tunnel entrance, no exit in range.
      if (isBelt(machine.type) && !links.conveyors.find(conveyor => conveyor.id === machine.id)?.target) {
        this.layers.marks.add(this.deadEnd(machine, machine.elevated ? UPPER_Y : 0));
      }
      if (machine.elevated) continue;
      for (const port of portsOf(machine)) this.layers.marks.add(this.port(port));
      if ((machine.level ?? 1) >= 2) this.layers.marks.add(this.badge(machine));
    }
  }

  private overlayMaterial(color: number, opacity: number): THREE.Material {
    const key = `${color}:${opacity}`;
    let material = this.overlayMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      this.overlayMaterials.set(key, material);
    }
    return material;
  }

  /** A coloured, see-through plate over a rectangle of tiles, with its outline when asked. */
  private overlay({ x, y, width, height }: Footprint, color: number, opacity: number, level: number, outline = true): THREE.Object3D {
    const group = new THREE.Group();
    group.position.set(x + width / 2, level, y + height / 2);
    group.scale.set(width, 1, height);
    if (opacity > 0) group.add(new THREE.Mesh(PLANE, this.overlayMaterial(color, opacity)));
    if (outline) {
      const key = `line:${color}`;
      let material = this.overlayMaterials.get(key) as THREE.LineBasicMaterial | undefined;
      if (!material) {
        material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
        this.overlayMaterials.set(key, material);
      }
      group.add(new THREE.LineSegments(this.edges, material));
    }
    group.renderOrder = 2;
    return group;
  }

  /** Arrow at a port: outputs and rejects point outward, inputs inward. */
  private port(port: WorldPort): THREE.Object3D {
    const direction = neighbour({ x: 0, y: 0 }, port.side);
    const arrow = new THREE.Mesh(this.cone, this.overlayMaterial(PORT_COLORS[port.kind], 1));
    arrow.position.set(port.tile.x + 0.5 + direction.x * 0.62, 0.16, port.tile.y + 0.5 + direction.y * 0.62);
    // The cone points to +x; turn it to the port's side, reversed for an input.
    const angle = Math.atan2(-direction.y, direction.x) + (port.kind === 'input' ? Math.PI : 0);
    arrow.rotation.y = angle;
    return arrow;
  }

  /** Red cross over the front edge of a conveyor that leads nowhere or faces another conveyor. */
  private deadEnd(tile: Tile & { rotation: Direction }, base: number): THREE.Object3D {
    const direction = neighbour({ x: 0, y: 0 }, tile.rotation);
    const group = new THREE.Group();
    group.position.set(tile.x + 0.5 + direction.x * 0.42, base + BELT_TOP + 0.12, tile.y + 0.5 + direction.y * 0.42);
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(BOX, this.overlayMaterial(0xff8267, 1));
      bar.scale.set(0.34, 0.06, 0.07);
      bar.rotation.y = angle;
      group.add(bar);
    }
    return group;
  }

  /** Amber plate on the roof corner of an upgraded building. */
  private badge(machine: Machine): THREE.Object3D {
    const { x, y, height } = footprintOf(machine);
    const plate = new THREE.Mesh(BOX, this.overlayMaterial(0xf0b24a, 1));
    plate.scale.set(0.3, 0.06, 0.18);
    plate.position.set(x + 0.25, heightOf(machine.type) + 0.04, y + height - 0.18);
    return plate;
  }

  private positionsOf(world: World): Map<number, MapPoint> {
    let positions = this.positionCache.get(world);
    if (!positions) {
      positions = unitPositions(world);
      this.positionCache.set(world, positions);
    }
    return positions;
  }

  /** Status light on each production machine: green working, amber waiting for parts, red output full. */
  private drawLights() {
    const world = this.world();
    const { dataView } = this.controls.store.getState();
    if (world === this.litWorld && dataView === this.drawnDataView) return;
    this.litWorld = world;
    this.drawnDataView = dataView;
    this.dirty = true;
    this.drawData(world, dataView);
    empty(this.layers.lights);
    for (const machine of world.machines) {
      if (!recipeOf(machine.type, undefined, undefined, undefined, undefined, machine.ore)) continue;
      const status = productionStatus(world, machine.id);
      const color = status === 'working' ? 0xbde778 : status === 'starved' ? 0xf0b24a : 0xff8267;
      const { x, y, width } = footprintOf(machine);
      const light = new THREE.Mesh(BOX, this.overlayMaterial(color, 1));
      light.scale.set(0.16, 0.16, 0.16);
      light.position.set(x + width - 0.22, heightOf(machine.type) + 0.1, y + 0.22);
      this.layers.lights.add(light);
    }
  }

  /**
   * Data view: a coloured plate over each building. Power: green when fully supplied, amber when short,
   * red without power, blue for sources and storage. Production: the state of each machine with a recipe.
   */
  private drawData(world: World, view: DataView) {
    empty(this.layers.data);
    if (view === 'none') return;
    const power = view === 'power' && world.utilities.enabled ? powerOf(world) : null;
    for (const machine of world.machines) {
      let color: number | null = null;
      if (view === 'power') {
        if (POWER_SOURCES[machine.type] || STORAGE_UNITS[machine.type] || isPlant(machine)) color = 0x2f80c9;
        else if (powerUse(machine) > 0) {
          const index = power?.machineNetwork.get(machine.id);
          const ratio = !world.utilities.enabled ? 1 : index === undefined ? 0 : power?.networks[index]?.ratio ?? 0;
          color = ratio >= 1 ? 0x4caf50 : ratio > 0 ? 0xf0b24a : 0xe53935;
        }
      } else if (recipeOf(machine.type, undefined, undefined, undefined, undefined, machine.ore) || machineRecipeOf(world, machine)) {
        const status = productionStatus(world, machine.id);
        color = status === 'working' ? 0x4caf50 : status === 'starved' ? 0xf0b24a : 0xe53935;
      }
      if (color === null) continue;
      const footprint = footprintOf(machine);
      this.layers.data.add(this.overlay(footprint, color, 0.55, (machine.elevated ? UPPER_Y : 0) + heightOf(machine.type) + 0.03));
    }
  }

  /** Screen position of the centre of a tile's top, for a tooltip; null before the view is ready. */
  screenOfTile(tile: Tile, height = 0): ScreenPoint | null {
    if (!this.ready) return null;
    return this.rig.screenOf(new THREE.Vector3(tile.x + 0.5, height, tile.y + 0.5));
  }

  /** Units are drawn between their previous and current tick positions. */
  private drawUnits() {
    if (!this.assets) return;
    const world = this.world();
    const current = this.positionsOf(world);
    const previous = this.positionsOf(this.previousWorld());
    const progress = this.controls.clock.progress;
    if (current.size > 0 || this.unitSprites.size > 0) this.dirty = true;
    for (const [id, sprite] of this.unitSprites) {
      if (!current.has(id)) {
        this.layers.units.remove(sprite);
        this.unitSprites.delete(id);
      }
    }
    for (const belt of Object.values(world.belts)) {
      for (const unit of belt) {
        const target = current.get(unit.id);
        if (!target) continue;
        const from = previous.get(unit.id) ?? target;
        let sprite = this.unitSprites.get(unit.id);
        if (!sprite) {
          sprite = new THREE.Sprite(this.itemMaterial(unit.item));
          sprite.scale.set(0.42, 0.42, 1);
          this.unitSprites.set(unit.id, sprite);
          this.layers.units.add(sprite);
        }
        sprite.position.set(
          from.x + (target.x - from.x) * progress,
          (target.up ? UPPER_Y : 0) + BELT_TOP + 0.2,
          from.y + (target.y - from.y) * progress,
        );
      }
    }
  }

  private itemMaterial(item: ItemType): THREE.SpriteMaterial {
    let material = this.itemMaterials.get(item);
    if (!material && this.assets) {
      material = new THREE.SpriteMaterial({ map: this.assets.items[item], transparent: true, alphaTest: 0.4 });
      this.itemMaterials.set(item, material);
    }
    return material ?? new THREE.SpriteMaterial();
  }

  /** Belts run at their real speed while the game runs, and stop when it is paused. */
  private scrollBelts(delta: number) {
    const { speed } = this.controls.store.getState();
    if (speed === 0 || !this.assets) return;
    const tilesPerSecond = CONVEYOR.speedUnitsPerTick * TIME.ticksPerSecond / CONVEYOR.lengthUnits * speed;
    for (const type of Object.keys(this.beltScroll) as ConveyorType[]) {
      // Under half a period per frame, so a fast belt never seems to run backwards.
      const step = Math.min(tilesPerSecond * CONVEYOR_SPEEDS[type] * 32 * delta / 1000, BELT_PERIOD / 2 - 1);
      this.beltScroll[type] = (this.beltScroll[type] + step) % BELT_PERIOD;
      const frame = Math.floor(this.beltScroll[type] / (BELT_PERIOD / BELT_FRAMES)) % BELT_FRAMES;
      const { straight, turn } = this.assets.belts[type];
      if (straight.offset.x !== frame / BELT_FRAMES) this.dirty = true;
      straight.offset.x = turn.offset.x = frame / BELT_FRAMES;
    }
  }

  private mark(footprint: Footprint, color: number, opacity: number, level = 0) {
    this.layers.preview.add(this.overlay(footprint, color, opacity, level + 0.05));
  }

  /** Small arrow on a tile of a conveyor line being drawn. */
  private lineArrow(tile: Tile & { rotation: Direction }, level: number) {
    const direction = neighbour({ x: 0, y: 0 }, tile.rotation);
    const arrow = new THREE.Mesh(this.cone, this.overlayMaterial(0xe6eee8, 0.9));
    arrow.position.set(tile.x + 0.5, level + 0.12, tile.y + 0.5);
    arrow.rotation.y = Math.atan2(-direction.y, direction.x);
    this.layers.preview.add(arrow);
  }

  private ghost(placement: Parameters<typeof buildingMesh>[1]) {
    if (!this.materials) return;
    this.layers.preview.add(buildingMesh(this.materials, placement, { ghost: true }));
  }

  private drawPreview() {
    this.dirty = true;
    empty(this.layers.preview);
    if (!this.ready) return;
    const world = this.world();
    const { tool, rotation, hover, selectedId, line, upper } = this.controls.store.getState();
    const elevated = buildsUpstairs({ tool, upper });
    const level = elevated ? UPPER_Y : 0;

    const floor = floorOf(tool);
    if (line && isCableTool(tool)) {
      const valid = networkError(world, line, tool) === null;
      for (const tile of line) this.mark({ ...tile, width: 1, height: 1 }, !valid ? 0xff8267 : networkColor(tool), 0.3);
      return;
    }
    if (line) {
      const conveyor = isBuildTool(tool) && isConveyor(tool);
      const valid = floor
        ? checkFloor(world, line, floor) === null
        : checkLine(world, line, isBuildTool(tool) && isLineType(tool) ? tool : 'conveyor', elevated) === null;
      for (const tile of line) {
        this.mark({ ...tile, width: 1, height: 1 }, !valid ? 0xff8267 : floor ? FLOOR_COLORS[floor] : 0xbde778, 0.28, level);
        if (conveyor) this.lineArrow(tile, level);
      }
      const last = line[line.length - 1];
      if (conveyor && last && !previewTarget(world, last, last.rotation, elevated)) this.layers.preview.add(this.deadEnd(last, level));
      return;
    }

    const { area, moving, demolition } = this.controls.store.getState();
    if (area) {
      const left = Math.min(area.from.x, area.to.x);
      const top = Math.min(area.from.y, area.to.y);
      for (const machine of machinesIn(world, area.from, area.to)) this.mark(footprintOf(machine), 0xff8267, 0.28);
      this.mark({ x: left, y: top, width: Math.abs(area.from.x - area.to.x) + 1, height: Math.abs(area.from.y - area.to.y) + 1 }, 0xff8267, 0);
      return;
    }
    for (const machine of world.machines) {
      if (demolition.includes(machine.id)) this.mark(footprintOf(machine), 0xff8267, 0.28);
    }

    const picked = tool === 'move' && moving ? world.machines.find(machine => machine.id === moving.id) : undefined;
    if (picked) {
      this.mark(footprintOf(picked), 0xa7e6da, 0.15);
      if (!hover) return;
      const placement = { type: picked.type, ...hover, rotation: moving?.rotation ?? picked.rotation };
      this.ghost(placement);
      const error = checkMove(world, picked, placement);
      this.mark(footprintOf(placement), error ? 0xff8267 : 0xbde778, 0.25);
      for (const port of portsOf(placement)) this.layers.preview.add(this.port(port));
      return;
    }

    const selected = world.machines.find(machine => machine.id === selectedId);
    if (selected) this.mark(footprintOf(selected), 0xa7e6da, 0.14, selected.elevated ? UPPER_Y : 0);
    const { selectedParcel } = this.controls.store.getState();
    if (selectedParcel !== null) this.mark(parcelBounds(selectedParcel), 0xbde778, 0.1);
    if (!hover) return;

    if (isCableTool(tool)) {
      const error = networkError(world, [hover], tool);
      this.mark({ ...hover, width: 1, height: 1 }, error ? 0xff8267 : networkColor(tool), 0.35);
      return;
    }

    if (floor) {
      const error = checkFloor(world, [hover], floor);
      this.mark({ ...hover, width: 1, height: 1 }, error ? 0xff8267 : FLOOR_COLORS[floor], 0.35);
      return;
    }

    if (isBuildTool(tool)) {
      const placement = { ...hover, type: tool, rotation, ...(elevated ? { elevated } : {}) };
      this.ghost(placement);
      const error = checkBuild(world, placement);
      this.mark(footprintOf(placement), error ? 0xff8267 : 0xbde778, 0.25, level);
      if (!elevated) for (const port of portsOf(placement)) this.layers.preview.add(this.port(port));
      if (isConveyor(tool) && !previewTarget(world, placement, rotation, elevated)) this.layers.preview.add(this.deadEnd(placement, level));
      return;
    }

    const pointed = machineAt(world, hover, upper);
    if (pointed && pointed.id !== selectedId) {
      this.mark(footprintOf(pointed), tool === 'demolish' ? 0xff8267 : tool === 'move' ? 0xbde778 : 0xa7e6da, 0.2, pointed.elevated ? UPPER_Y : 0);
    } else if (!pointed && fitsMap(world, { ...hover, width: 1, height: 1 })) {
      this.mark({ ...hover, width: 1, height: 1 }, 0x859c8e, 0.12);
    }
  }
}

/** Why a cable or pipe tool cannot act on the tiles, or null. */
function networkError(world: World, tiles: readonly { x: number; y: number }[], tool: CableTool) {
  return isPipeTool(tool) ? checkPipes(world, tiles, lays(tool)) : checkCables(world, tiles, lays(tool));
}

function networkColor(tool: CableTool): number {
  return !lays(tool) ? 0x8d948c : isPipeTool(tool) ? 0x4a96d2 : 0xf2ce48;
}
