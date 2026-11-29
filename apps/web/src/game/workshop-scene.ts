import { CONVEYOR, CONVEYOR_SPEEDS, ITEM_TYPES, LAND, MACHINE_TYPES, TIME, WORKSHOP, isBelt, isConveyor, isLineType, recipeOf } from '@silicon-empire/game-data';
import type { ConveyorType } from '@silicon-empire/game-data';
import {
  checkBuild, checkCables, checkPipes, checkMove, depositsOf, checkFloor, checkLine, fitsMap, siteOf, siteView, footprintOf, linksOf, machineAt, neighbour, portsOf, previewTarget, productionStatus,
  ownedBounds, parcelBounds, parcelForSale, parcelPrice, powerOf, roomsOf,
} from '@silicon-empire/simulation';
import Phaser from 'phaser';
import { ITEM_ART } from '../art/items';
import { FLOOR_ART } from '../art/floors';
import { BELT_ART, BELT_FRAMES, BELT_PERIOD, MACHINE_ART } from '../art/machines';
import { currentTranslator } from '../i18n';
import { buildsUpstairs, floorOf, isBuildTool, isCableTool, isDrawTool, isPipeTool, lays, machinesIn } from './controls';
import type { CableTool } from './controls';
import { createFloor } from './floor';
import { Landscape, RING_TILES, preloadLandscape } from './landscape';
import type { DepositKind, Direction, FloorType, RegionId, RoomType } from '@silicon-empire/game-data';
import type { Footprint, Machine, Placement, Simulation, Tile, World, WorldPort } from '@silicon-empire/simulation';
import type { WorkshopControls } from './controls';

export const MIN_ZOOM = 0.38;
export const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 1.25;
/** The camera can show the scenery around the land. */
const MAP_MARGIN = RING_TILES * WORKSHOP.tileSize;
const TILE = WORKSHOP.tileSize;
const UP = ['w', 'z', 'arrowup'];
const LEFT = ['a', 'q', 'arrowleft'];
const DOWN = ['s', 'arrowdown'];
const RIGHT = ['d', 'arrowright'];
const MOVE_KEYS = new Set([...UP, ...LEFT, ...DOWN, ...RIGHT, ' ']);

interface Point { x: number; y: number }

const PORT_COLORS = { input: 0xbde778, output: 0xf0b24a, reject: 0xff8267 } as const;
const itemKey = (item: string) => `item:${item}`;
const floorKey = (floor: string) => `floor:${floor}`;
const FLOOR_COLORS: Record<FloorType, number> = { concrete: 0x859c8e, tiles: 0xb0b4ac, wood: 0x80583a, clean: 0xcedee4 };
const ROOM_COLORS: Record<RoomType, number> = { 'clean-room': 0x8cc8ff, office: 0xf0b24a, 'break-room': 0x7fd1b9, empty: 0x859c8e };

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

/** Screen position of every unit on a belt or held by a splitter or merger, by unit id. */
function unitPositions(world: World): Map<number, Point> {
  const positions = new Map<number, Point>();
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
      positions.set(unit.id, {
        x: (conveyor.x + 0.5 + direction.x * along) * TILE,
        y: (conveyor.y + 0.5 + direction.y * along) * TILE,
      });
    }
  }
  for (const [id, router] of Object.entries(world.routers)) {
    const machine = machines.get(id);
    if (machine && router.held) positions.set(router.held.id, { x: (machine.x + 0.5) * TILE, y: (machine.y + 0.5) * TILE });
  }
  return positions;
}

interface PointerGesture {
  id: number;
  start: Point;
  previous: Point;
  pan: boolean;
  click: boolean;
  moved: boolean;
  /** Left drag with the conveyor tool draws a line. */
  drawing: boolean;
  /** Rectangle selection with the demolition tool. */
  area: boolean;
}

export class WorkshopScene extends Phaser.Scene {
  private readonly canvasInput = new AbortController();
  private readonly keys = new Set<string>();
  private center: Point = { x: 0, y: 0 };
  private hoverPoint: Point | null = null;
  private gesture: PointerGesture | null = null;
  private ready = false;
  private equipment!: Phaser.GameObjects.Container;
  private ports!: Phaser.GameObjects.Graphics;
  private alerts!: Phaser.GameObjects.Graphics;
  private statusLights!: Phaser.GameObjects.Graphics;
  private litWorld: World | null = null;
  private units!: Phaser.GameObjects.Container;
  private outline!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  /** Upper level, drawn over the ground: shadows, belts, then the units they carry and their alerts. */
  private upperShadow!: Phaser.GameObjects.Graphics;
  private upperEquipment!: Phaser.GameObjects.Container;
  private upperUnits!: Phaser.GameObjects.Container;
  private upperAlerts!: Phaser.GameObjects.Graphics;
  private upperBelts = new Set<number>();
  private drawnMachines: readonly Machine[] | null = null;
  /** Belt sprites, animated by tier, and how far each tier's print has scrolled in pixels. */
  private belts: { readonly sprite: Phaser.GameObjects.Image; readonly type: ConveyorType }[] = [];
  private beltScroll: Record<ConveyorType, number> = { conveyor: 0, 'conveyor-fast': 0, 'conveyor-express': 0 };
  private drawnFloors: World['floors'] | null = null;
  private floorLayer!: Phaser.GameObjects.Container;
  private roomTint!: Phaser.GameObjects.Graphics;
  private roomLabels!: Phaser.GameObjects.Container;
  private land!: Phaser.GameObjects.Graphics;
  /** Deposits of the plot, under the buildings. */
  private deposits!: Phaser.GameObjects.Graphics;
  private drawnDeposits: string | null = null;
  private landLabels!: Phaser.GameObjects.Container;
  private drawnParcels: World['parcels'] | null = null;
  private landscape!: Landscape;
  private viewCache: { source: World; site: RegionId | null; view: World } | null = null;
  private previousCache: { source: World; site: RegionId | null; view: World } | null = null;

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
  private cableLayer!: Phaser.GameObjects.Graphics;
  private pipeLayer!: Phaser.GameObjects.Graphics;
  private drawnCables: World['cables'] | null = null;
  private drawnPipes: World['pipes'] | null = null;
  private readonly unitSprites = new Map<number, Phaser.GameObjects.Image>();
  private positionCache = new WeakMap<World, Map<number, Point>>();

  constructor(
    private readonly simulation: Simulation,
    private readonly controls: WorkshopControls,
    private readonly onReady: () => void,
  ) {
    super('workshop');
  }

  preload() {
    for (const type of MACHINE_TYPES) this.load.image(type, MACHINE_ART[type]);
    for (const item of ITEM_TYPES) this.load.image(itemKey(item), ITEM_ART[item]);
    for (const [type, art] of Object.entries(BELT_ART)) {
      this.load.spritesheet(`${type}-belt`, art.straight, { frameWidth: TILE, frameHeight: TILE });
      this.load.spritesheet(`${type}-turn-belt`, art.turn, { frameWidth: TILE, frameHeight: TILE });
    }
    for (const [floor, art] of Object.entries(FLOOR_ART)) this.load.image(floorKey(floor), art);
    preloadLandscape(this);
  }

  create() {
    const world = this.world();
    createFloor(this, world.columns, world.rows);
    this.landscape = new Landscape(this, world.columns, world.rows);
    this.floorLayer = this.add.container(0, 0).setDepth(0.5);
    this.roomTint = this.add.graphics().setDepth(0.6);
    this.cableLayer = this.add.graphics().setDepth(0.9);
    this.pipeLayer = this.add.graphics().setDepth(0.85);
    this.roomLabels = this.add.container(0, 0).setDepth(2.6);
    this.land = this.add.graphics().setDepth(2.7);
    this.deposits = this.add.graphics().setDepth(0.95);
    this.landLabels = this.add.container(0, 0).setDepth(2.75);
    this.equipment = this.add.container(0, 0).setDepth(1);
    this.units = this.add.container(0, 0).setDepth(1.5);
    this.ports = this.add.graphics().setDepth(1.8);
    this.alerts = this.add.graphics().setDepth(1.9);
    this.statusLights = this.add.graphics().setDepth(1.95);
    this.upperShadow = this.add.graphics().setDepth(1.96);
    this.upperEquipment = this.add.container(0, 0).setDepth(1.97);
    this.upperUnits = this.add.container(0, 0).setDepth(1.98);
    this.upperAlerts = this.add.graphics().setDepth(1.99);
    this.ghost = this.add.image(0, 0, MACHINE_TYPES[0]).setDepth(2).setAlpha(0.55);
    this.outline = this.add.graphics().setDepth(3);
    this.ready = true;
    this.resetView();
    this.drawEquipment(world);
    this.drawPreview();

    const unsubscribeWorld = this.simulation.subscribe(cause => {
      if (cause !== 'command') return;
      this.drawEquipment(this.world());
      this.drawPreview();
    });
    const unsubscribeUi = this.controls.store.subscribe((state, previous) => {
      if (state.site !== previous.site) {
        // Another site: redraw everything for its layout and centre on its land.
        this.drawnMachines = null;
        this.drawnFloors = null;
        this.drawnParcels = null;
        this.drawnCables = null;
        this.drawnPipes = null;
        this.drawEquipment(this.world());
        this.resetView();
      }
      // A panel asked to show a machine: centre the map on it.
      if (state.focus && state.focus !== previous.focus) {
        this.center = { x: state.focus.x * TILE, y: state.focus.y * TILE };
        this.syncCamera();
      }
      if (state.hover !== previous.hover || state.tool !== previous.tool || state.line !== previous.line ||
          state.rotation !== previous.rotation || state.selectedId !== previous.selectedId ||
          state.selectedParcel !== previous.selectedParcel || state.area !== previous.area ||
          state.moving !== previous.moving || state.demolition !== previous.demolition || state.upper !== previous.upper) {
        this.drawPreview();
      }
    });

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize);
    this.bindCanvasInput();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ready = false;
      this.canvasInput.abort();
      unsubscribeWorld();
      unsubscribeUi();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize);
    });
    this.onReady();
  }

  update(_time: number, delta: number) {
    this.landscape.update(this.world());
    this.drawUnits();
    this.drawLights();
    this.scrollBelts(delta);
    const hasKey = (keys: string[]) => Number(keys.some(key => this.keys.has(key)));
    const x = hasKey(RIGHT) - hasKey(LEFT);
    const y = hasKey(DOWN) - hasKey(UP);
    if (x === 0 && y === 0) return;
    const speed = 580 * Math.min(delta, 50) / 1000 / Math.hypot(x, y);
    this.panBy(x * speed, y * speed);
  }

  resetView() {
    if (!this.ready) return;
    // Centre on the owned land, not on the whole map.
    const { x, y, width, height } = ownedBounds(this.world());
    this.center = { x: (x + width / 2) * TILE, y: (y + height / 2) * TILE };
    this.cameras.main.setZoom(1);
    this.controls.store.setState({ zoom: 1 });
    this.syncCamera();
  }

  zoomBy(factor: number, point?: Point) {
    if (!this.ready) return;
    const camera = this.cameras.main;
    const anchor = point ?? { x: camera.width / 2, y: camera.height / 2 };
    const before = this.worldPoint(anchor);
    const zoom = Phaser.Math.Clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (zoom === camera.zoom) return;
    camera.setZoom(zoom);

    const after = this.worldPoint(anchor);
    this.center.x += before.x - after.x;
    this.center.y += before.y - after.y;
    this.controls.store.setState({ zoom });
    this.syncCamera();
  }

  private onResize = () => { this.syncCamera(); };

  private syncCamera() {
    const camera = this.cameras.main;
    const { columns, rows } = this.world();
    const clampAxis = (coordinate: number, size: number, viewport: number) => {
      const halfMap = size * TILE / 2;
      const range = Math.max(0, halfMap + MAP_MARGIN - viewport / (2 * camera.zoom));
      return Phaser.Math.Clamp(coordinate, halfMap - range, halfMap + range);
    };
    this.center.x = clampAxis(this.center.x, columns, camera.width);
    this.center.y = clampAxis(this.center.y, rows, camera.height);
    camera.centerOn(this.center.x, this.center.y);
    this.updateAim(this.hoverPoint);
  }

  private worldPoint(point: Point): Point {
    const camera = this.cameras.main;
    return {
      x: this.center.x + (point.x - camera.width / 2) / camera.zoom,
      y: this.center.y + (point.y - camera.height / 2) / camera.zoom,
    };
  }

  private tileAt(point: Point): Tile {
    const world = this.worldPoint(point);
    return { x: Math.floor(world.x / TILE), y: Math.floor(world.y / TILE) };
  }

  private updateAim(point: Point | null) {
    this.hoverPoint = point;
    this.controls.aimAt(point ? this.tileAt(point) : null);
  }

  private panBy(x: number, y: number) {
    const zoom = this.cameras.main.zoom;
    this.center.x += x / zoom;
    this.center.y += y / zoom;
    this.syncCamera();
  }

  private canvasPoint(event: MouseEvent): Point {
    const bounds = this.game.canvas.getBoundingClientRect();
    const camera = this.cameras.main;
    return {
      x: (event.clientX - bounds.left) * camera.width / bounds.width,
      y: (event.clientY - bounds.top) * camera.height / bounds.height,
    };
  }

  private bindCanvasInput() {
    const canvas = this.game.canvas;
    const options = { signal: this.canvasInput.signal };
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'region');
    canvas.setAttribute('aria-label', currentTranslator().t.viewport.grid);
    canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      const point = this.canvasPoint(event);
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1;
      const amount = Phaser.Math.Clamp(event.deltaY * unit, -160, 160);
      this.hoverPoint = point;
      this.zoomBy(Math.exp(-amount / 550), point);
      this.updateAim(point);
    }, { ...options, passive: false });
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || this.gesture || event.button > 2) return;
      const point = this.canvasPoint(event);
      const click = event.button === 0 && !this.keys.has(' ');
      const { tool } = this.controls.store.getState();
      const drawing = click && event.pointerType !== 'touch' && isDrawTool(tool);
      const area = click && event.pointerType !== 'touch' && tool === 'demolish';
      this.gesture = {
        id: event.pointerId,
        start: point,
        previous: point,
        pan: !click || event.pointerType === 'touch',
        click,
        moved: false,
        drawing,
        area,
      };
      if (drawing) this.controls.startLine(this.tileAt(point));
      if (area) this.controls.startArea(this.tileAt(point));
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      this.updateAim(point);
      event.preventDefault();
    }, options);
    canvas.addEventListener('pointermove', event => {
      if (!event.isPrimary) return;
      const point = this.canvasPoint(event);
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
      const point = this.canvasPoint(event);
      const inCanvas = point.x >= 0 && point.y >= 0 &&
        point.x < this.cameras.main.width && point.y < this.cameras.main.height;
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

  private positionSprite(sprite: Phaser.GameObjects.Image, placement: Placement) {
    const { x, y, width, height } = footprintOf(placement);
    sprite.setPosition((x + width / 2) * TILE, (y + height / 2) * TILE);
    sprite.setAngle(placement.rotation * 90);
  }

  /** Cables as yellow lines between neighbouring tiles; grey on networks without power. */
  private drawCables(world: World) {
    if (world.cables === this.drawnCables && world.machines === this.drawnMachines) return;
    this.drawnCables = world.cables;
    this.cableLayer.clear();
    const cables = new Set(world.cables);
    const { networks, machineNetwork } = powerOf(world);
    const live = networks.some(network => network.supplyKw > 0) && machineNetwork.size > 0;
    const color = live ? 0xf2ce48 : 0x8d948c;
    for (const tile of world.cables) {
      const x = (tile % world.columns + 0.5) * TILE;
      const y = (Math.floor(tile / world.columns) + 0.5) * TILE;
      this.cableLayer.lineStyle(3, 0x101615, 0.85);
      if (tile % world.columns < world.columns - 1 && cables.has(tile + 1)) this.cableLayer.lineBetween(x, y, x + TILE, y);
      if (cables.has(tile + world.columns)) this.cableLayer.lineBetween(x, y, x, y + TILE);
      this.cableLayer.lineStyle(1.5, color, 1);
      if (tile % world.columns < world.columns - 1 && cables.has(tile + 1)) this.cableLayer.lineBetween(x, y, x + TILE, y);
      if (cables.has(tile + world.columns)) this.cableLayer.lineBetween(x, y, x, y + TILE);
      this.cableLayer.fillStyle(0x101615, 0.9).fillCircle(x, y, 3.5);
      this.cableLayer.fillStyle(color, 1).fillCircle(x, y, 2);
    }
  }

  /** Pipes under the buildings: a blue line between neighbouring pipe tiles, with a flange on each tile. */
  private drawPipes(world: World) {
    if (world.pipes === this.drawnPipes) return;
    this.drawnPipes = world.pipes;
    this.pipeLayer.clear();
    const pipes = new Set(world.pipes ?? []);
    for (const tile of pipes) {
      const x = (tile % world.columns + 0.5) * TILE;
      const y = (Math.floor(tile / world.columns) + 0.5) * TILE;
      const right = tile % world.columns < world.columns - 1 && pipes.has(tile + 1);
      const down = pipes.has(tile + world.columns);
      this.pipeLayer.lineStyle(9, 0x1d3b56, 0.9);
      if (right) this.pipeLayer.lineBetween(x, y, x + TILE, y);
      if (down) this.pipeLayer.lineBetween(x, y, x, y + TILE);
      this.pipeLayer.lineStyle(5, 0x4a96d2, 1);
      if (right) this.pipeLayer.lineBetween(x, y, x + TILE, y);
      if (down) this.pipeLayer.lineBetween(x, y, x, y + TILE);
      this.pipeLayer.fillStyle(0x9aa6b0, 1).fillCircle(x, y, 6);
      this.pipeLayer.fillStyle(0x4a96d2, 1).fillCircle(x, y, 3.5);
    }
  }

  /** Veil over the fields of the parcels not owned yet; parcels for sale show their price. */
  private drawLand(world: World) {
    if (world.parcels === this.drawnParcels) return;
    this.drawnParcels = world.parcels;
    this.land.clear();
    this.landLabels.removeAll(true);
    const { t, money } = currentTranslator();
    const price = money(parcelPrice(world));
    for (let parcel = 0; parcel < LAND.gridColumns * LAND.gridRows; parcel++) {
      if (world.parcels.includes(parcel)) continue;
      const { x, y, width, height } = parcelBounds(parcel);
      // Light veil: the fields stay visible.
      this.land.fillStyle(0x0b100f, 0.35).fillRect(x * TILE, y * TILE, width * TILE, height * TILE);
      if (!parcelForSale(world, parcel)) continue;
      this.land.lineStyle(2, 0xbde778, 0.7).strokeRect(x * TILE + 3, y * TILE + 3, width * TILE - 6, height * TILE - 6);
      this.landLabels.add(this.add.text(
        (x + width / 2) * TILE, (y + height / 2) * TILE, `${t.land.forSale}\n${price}`,
        {
          fontFamily: 'Inter, system-ui, sans-serif', fontSize: '44px', fontStyle: '700', color: '#bde778', align: 'center',
          backgroundColor: '#101615cc', padding: { x: 18, y: 10 },
        },
      ).setOrigin(0.5).setAlpha(0.9));
    }
  }

  /** Painted floors under the buildings, then a tint and a name for each room. */
  private drawFloorsAndRooms(world: World) {
    if (world.floors !== this.drawnFloors) {
      this.drawnFloors = world.floors;
      this.floorLayer.removeAll(true);
      for (const [key, floor] of Object.entries(world.floors)) {
        const index = Number(key);
        const x = index % world.columns;
        const y = Math.floor(index / world.columns);
        this.floorLayer.add(this.add.image((x + 0.5) * TILE, (y + 0.5) * TILE, floorKey(floor)));
      }
    }
    this.roomTint.clear();
    this.roomLabels.removeAll(true);
    const { t } = currentTranslator();
    for (const room of roomsOf(world).rooms) {
      const color = ROOM_COLORS[room.type];
      let sumX = 0;
      let sumY = 0;
      for (const tile of room.tiles) {
        const x = tile % world.columns;
        const y = Math.floor(tile / world.columns);
        sumX += x;
        sumY += y;
        this.roomTint.fillStyle(color, 0.07).fillRect(x * TILE, y * TILE, TILE, TILE);
      }
      const label = this.add.text(
        (sumX / room.tiles.length + 0.5) * TILE, (sumY / room.tiles.length + 0.5) * TILE, t.rooms.types[room.type],
        { fontFamily: 'Inter, system-ui, sans-serif', fontSize: '10px', fontStyle: '600', color: '#e6eee8', backgroundColor: '#101615cc', padding: { x: 4, y: 2 } },
      ).setOrigin(0.5).setAlpha(0.85);
      this.roomLabels.add(label);
    }
  }

  /** Ore patches where an extractor can stand: rock colour of the ore, a ring by purity. */
  private drawDeposits(world: World) {
    const key = `${world.region ?? ''}:${world.plot ?? ''}`;
    if (key === this.drawnDeposits) return;
    this.drawnDeposits = key;
    this.deposits.clear();
    const colors: Readonly<Record<DepositKind, number>> = {
      'copper-ore': 0xd08a5a, 'quartz-sand': 0xe6dcb8, 'iron-ore': 0x9a6f62, coal: 0x3a3a3e,
      water: 0x4a96d2, oil: 0x2c241e, 'gas-field': 0xb4c8e6, 'gas-well': 0x8ea8cc, geyser: 0xe8eef0,
    };
    const rings = { poor: 1, normal: 2, rich: 3 } as const;
    for (const deposit of depositsOf(world)) {
      const left = deposit.x * TILE;
      const top = deposit.y * TILE;
      this.deposits.fillStyle(0x1b2520, 0.85).fillRect(left, top, TILE * 2, TILE * 2);
      this.deposits.fillStyle(colors[deposit.ore], 0.9);
      for (const [dx, dy, size] of [[12, 14, 9], [34, 10, 7], [22, 34, 11], [44, 40, 8], [10, 46, 6]] as const) {
        this.deposits.fillCircle(left + dx, top + dy, size);
      }
      this.deposits.lineStyle(rings[deposit.purity] * 1.5, colors[deposit.ore], 0.9).strokeRect(left + 2, top + 2, TILE * 2 - 4, TILE * 2 - 4);
    }
  }

  private drawEquipment(world: World) {
    this.drawLand(world);
    this.drawDeposits(world);
    this.drawCables(world);
    this.drawPipes(world);
    if (world.machines === this.drawnMachines && world.floors === this.drawnFloors) return;
    const layoutChanged = world.machines !== this.drawnMachines;
    this.drawFloorsAndRooms(world);
    if (!layoutChanged) return;
    this.drawnMachines = world.machines;
    this.equipment.removeAll(true);
    this.upperEquipment.removeAll(true);
    this.upperShadow.clear();
    this.upperAlerts.clear();
    this.upperBelts = new Set(world.machines.filter(machine => machine.elevated).map(machine => machine.id));
    this.belts = [];
    this.ports.clear();
    this.alerts.clear();
    const links = linksOf(world);
    for (const machine of world.machines) {
      const sprite = this.add.image(0, 0, machine.type);
      this.positionSprite(sprite, machine);
      if (isConveyor(machine.type)) {
        const entry = entryDirection(world, machine);
        // The turn sprite brings units in from the west of a north-facing belt; it is mirrored for the east.
        const turn = entry !== machine.rotation;
        sprite.setTexture(`${machine.type}${turn ? '-turn' : ''}-belt`, this.beltFrame(machine.type));
        if (turn) sprite.setFlipX(entry === (machine.rotation + 3) % 4);
        this.belts.push({ sprite, type: machine.type });
      }
      // A belt that leads nowhere; for a tunnel entrance, no exit in range.
      if (isBelt(machine.type) && !links.conveyors.find(conveyor => conveyor.id === machine.id)?.target) {
        this.drawDeadEnd(machine.elevated ? this.upperAlerts : this.alerts, machine);
      }
      if (machine.elevated) {
        // Pillars lift the belt: its shadow falls below and to the right.
        const left = machine.x * TILE;
        const top = machine.y * TILE;
        this.upperShadow.fillStyle(0x050807, 0.42).fillRect(left + 5, top + 7, TILE, TILE);
        // Two pillar heads show at the corners nearest the shadow.
        this.upperShadow.fillStyle(0x9aa29a, 1).fillRect(left + 2, top + TILE - 2, 5, 4).fillRect(left + TILE - 5, top + TILE - 2, 5, 4);
        this.upperEquipment.add(sprite);
        continue;
      }
      this.equipment.add(sprite);
      for (const port of portsOf(machine)) this.drawPort(this.ports, port);
      if (machine.level === 2) this.drawMk2Badge(machine);
    }
  }

  private beltFrame(type: ConveyorType): number {
    return Math.floor(this.beltScroll[type] / (BELT_PERIOD / BELT_FRAMES)) % BELT_FRAMES;
  }

  /** Belts run at their real speed while the game runs, and stop when it is paused. */
  private scrollBelts(delta: number) {
    const { speed } = this.controls.store.getState();
    if (speed === 0 || this.belts.length === 0) return;
    const tilesPerSecond = CONVEYOR.speedUnitsPerTick * TIME.ticksPerSecond / CONVEYOR.lengthUnits * speed;
    for (const type of Object.keys(this.beltScroll) as ConveyorType[]) {
      // Under half a period per frame, so a fast belt never seems to run backwards.
      const step = Math.min(tilesPerSecond * CONVEYOR_SPEEDS[type] * TILE * Math.min(delta, 50) / 1000, BELT_PERIOD / 2 - 1);
      this.beltScroll[type] = (this.beltScroll[type] + step) % BELT_PERIOD;
    }
    for (const { sprite, type } of this.belts) sprite.setFrame(this.beltFrame(type));
  }

  /** Small amber plate with two chevrons on the south-west corner of an upgraded machine. */
  private drawMk2Badge(machine: Machine) {
    const { x, y, height } = footprintOf(machine);
    const left = x * TILE + 3;
    const bottom = (y + height) * TILE - 3;
    this.alerts.fillStyle(0x101615, 0.92).fillRect(left, bottom - 9, 14, 9);
    this.alerts.lineStyle(1.5, 0xf0b24a, 1);
    for (const offset of [0, 5]) {
      this.alerts.lineBetween(left + 3 + offset, bottom - 2, left + 5 + offset, bottom - 7);
      this.alerts.lineBetween(left + 5 + offset, bottom - 7, left + 7 + offset, bottom - 2);
    }
  }

  /** Red cross on the front edge of a conveyor that leads nowhere or faces another conveyor. */
  private drawDeadEnd(graphics: Phaser.GameObjects.Graphics, tile: Tile & { rotation: Direction }) {
    const direction = neighbour({ x: 0, y: 0 }, tile.rotation);
    const x = (tile.x + 0.5 + direction.x * 0.42) * TILE;
    const y = (tile.y + 0.5 + direction.y * 0.42) * TILE;
    graphics.fillStyle(0x101615, 0.9).fillCircle(x, y, 6);
    graphics.lineStyle(2, 0xff8267, 1).lineBetween(x - 3, y - 3, x + 3, y + 3).lineBetween(x - 3, y + 3, x + 3, y - 3);
  }

  /** Output and reject arrows point outward. Input arrows point inward. */
  private drawPort(graphics: Phaser.GameObjects.Graphics, port: WorldPort) {
    const direction = neighbour({ x: 0, y: 0 }, port.side);
    const across = { x: -direction.y, y: direction.x };
    const edge = {
      x: (port.tile.x + 0.5 + direction.x / 2) * TILE,
      y: (port.tile.y + 0.5 + direction.y / 2) * TILE,
    };
    const sign = port.kind === 'input' ? -1 : 1;
    const tip = { x: edge.x + direction.x * 4 * sign, y: edge.y + direction.y * 4 * sign };
    const base = { x: edge.x - direction.x * 3 * sign, y: edge.y - direction.y * 3 * sign };
    graphics.fillStyle(0x101615, 0.85).fillCircle(edge.x, edge.y, 6);
    graphics.fillStyle(PORT_COLORS[port.kind], 1).fillTriangle(
      tip.x, tip.y,
      base.x + across.x * 4, base.y + across.y * 4,
      base.x - across.x * 4, base.y - across.y * 4,
    );
  }

  private positionsOf(world: World): Map<number, Point> {
    let positions = this.positionCache.get(world);
    if (!positions) {
      positions = unitPositions(world);
      this.positionCache.set(world, positions);
    }
    return positions;
  }

  /** Units are drawn between their previous and current tick positions. */
  /** Status light on each production machine: green working, amber waiting for parts, red output full. */
  private drawLights() {
    const world = this.world();
    if (world === this.litWorld) return;
    this.litWorld = world;
    this.statusLights.clear();
    for (const machine of world.machines) {
      if (!recipeOf(machine.type, undefined, undefined, undefined, undefined, machine.ore)) continue;
      const status = productionStatus(world, machine.id);
      const color = status === 'working' ? 0xbde778 : status === 'starved' ? 0xf0b24a : 0xff8267;
      const { x, y, width } = footprintOf(machine);
      const cx = (x + width) * TILE - 7;
      const cy = y * TILE + 8;
      this.statusLights.fillStyle(0x101615, 0.9).fillCircle(cx, cy, 5);
      this.statusLights.fillStyle(color, 1).fillCircle(cx, cy, 3);
    }
  }

  private drawUnits() {
    const world = this.world();
    const current = this.positionsOf(world);
    const previous = this.positionsOf(this.previousWorld());
    const progress = this.controls.clock.progress;
    const belts = Object.entries(world.belts);

    for (const [id, sprite] of this.unitSprites) {
      if (!current.has(id)) {
        sprite.destroy();
        this.unitSprites.delete(id);
      }
    }
    for (const [beltId, belt] of belts) {
      // Units on an upper conveyor are drawn over the ground level.
      const layer = this.upperBelts.has(Number(beltId)) ? this.upperUnits : this.units;
      for (const unit of belt) {
        const target = current.get(unit.id);
        if (!target) continue;
        const from = previous.get(unit.id) ?? target;
        let sprite = this.unitSprites.get(unit.id);
        if (!sprite) {
          sprite = this.add.image(0, 0, itemKey(unit.item));
          this.unitSprites.set(unit.id, sprite);
        }
        if (sprite.parentContainer !== layer) layer.add(sprite);
        sprite.setPosition(from.x + (target.x - from.x) * progress, from.y + (target.y - from.y) * progress);
      }
    }
  }

  private markFootprint({ x, y, width, height }: Footprint, color: number, alpha: number) {
    const left = x * TILE;
    const top = y * TILE;
    this.outline.fillStyle(color, alpha).fillRect(left, top, width * TILE, height * TILE);
    this.outline.lineStyle(1, color, 0.9).strokeRect(left + 1, top + 1, width * TILE - 2, height * TILE - 2);
  }

  private drawLineArrow(tile: Tile & { rotation: Direction }) {
    const direction = neighbour({ x: 0, y: 0 }, tile.rotation);
    const across = { x: -direction.y, y: direction.x };
    const centre = { x: (tile.x + 0.5) * TILE, y: (tile.y + 0.5) * TILE };
    this.outline.fillStyle(0xe6eee8, 0.9).fillTriangle(
      centre.x + direction.x * 7, centre.y + direction.y * 7,
      centre.x - direction.x * 4 + across.x * 6, centre.y - direction.y * 4 + across.y * 6,
      centre.x - direction.x * 4 - across.x * 6, centre.y - direction.y * 4 - across.y * 6,
    );
  }

  private drawPreview() {
    this.outline.clear();
    this.ghost.setVisible(false);
    const world = this.world();
    const { tool, rotation, hover, selectedId, line, upper } = this.controls.store.getState();
    const elevated = buildsUpstairs({ tool, upper });

    const floor = floorOf(tool);
    if (line && isCableTool(tool)) {
      const valid = networkError(world, line, tool) === null;
      for (const tile of line) this.markFootprint({ ...tile, width: 1, height: 1 }, !valid ? 0xff8267 : networkColor(tool), 0.25);
      return;
    }
    if (line) {
      const conveyor = isBuildTool(tool) && isConveyor(tool);
      const valid = floor
        ? checkFloor(world, line, floor) === null
        : checkLine(world, line, isBuildTool(tool) && isLineType(tool) ? tool : 'conveyor', elevated) === null;
      for (const tile of line) {
        this.markFootprint({ ...tile, width: 1, height: 1 }, !valid ? 0xff8267 : floor ? FLOOR_COLORS[floor] : 0xbde778, 0.22);
        if (conveyor) this.drawLineArrow(tile);
      }
      const last = line[line.length - 1];
      if (conveyor && last && !previewTarget(world, last, last.rotation, elevated)) this.drawDeadEnd(this.outline, last);
      return;
    }

    const { area, moving, demolition } = this.controls.store.getState();
    if (area) {
      const left = Math.min(area.from.x, area.to.x);
      const top = Math.min(area.from.y, area.to.y);
      for (const machine of machinesIn(world, area.from, area.to)) this.markFootprint(footprintOf(machine), 0xff8267, 0.22);
      this.outline.lineStyle(2, 0xff8267, 0.95).strokeRect(left * TILE, top * TILE,
        (Math.abs(area.from.x - area.to.x) + 1) * TILE, (Math.abs(area.from.y - area.to.y) + 1) * TILE);
      return;
    }
    for (const machine of world.machines) {
      if (demolition.includes(machine.id)) this.markFootprint(footprintOf(machine), 0xff8267, 0.22);
    }

    const picked = tool === 'move' && moving ? world.machines.find(machine => machine.id === moving.id) : undefined;
    if (picked) {
      this.markFootprint(footprintOf(picked), 0xa7e6da, 0.12);
      if (!hover) return;
      const placement = { type: picked.type, ...hover, rotation: moving?.rotation ?? picked.rotation };
      this.ghost.setTexture(picked.type).setVisible(true);
      this.positionSprite(this.ghost, placement);
      const error = checkMove(world, picked, placement);
      this.markFootprint(footprintOf(placement), error ? 0xff8267 : 0xbde778, 0.2);
      for (const port of portsOf(placement)) this.drawPort(this.outline, port);
      return;
    }

    const selected = world.machines.find(machine => machine.id === selectedId);
    if (selected) this.markFootprint(footprintOf(selected), 0xa7e6da, 0.09);
    const { selectedParcel } = this.controls.store.getState();
    if (selectedParcel !== null) this.markFootprint(parcelBounds(selectedParcel), 0xbde778, 0.08);
    if (!hover) return;

    if (isCableTool(tool)) {
      const error = networkError(world, [hover], tool);
      this.markFootprint({ ...hover, width: 1, height: 1 }, error ? 0xff8267 : networkColor(tool), 0.3);
      return;
    }

    if (floor) {
      const error = checkFloor(world, [hover], floor);
      this.markFootprint({ ...hover, width: 1, height: 1 }, error ? 0xff8267 : FLOOR_COLORS[floor], 0.3);
      return;
    }

    if (isBuildTool(tool)) {
      const placement = { ...hover, type: tool, rotation, ...(elevated ? { elevated } : {}) };
      this.ghost.setTexture(tool).setVisible(true);
      this.positionSprite(this.ghost, placement);
      const error = checkBuild(world, placement);
      this.markFootprint(footprintOf(placement), error ? 0xff8267 : 0xbde778, 0.2);
      for (const port of portsOf(placement)) this.drawPort(this.outline, port);
      if (isConveyor(tool) && !previewTarget(world, placement, rotation, elevated)) this.drawDeadEnd(this.outline, placement);
      return;
    }

    const pointed = machineAt(world, hover, upper);
    if (pointed && pointed.id !== selectedId) {
      this.markFootprint(footprintOf(pointed), tool === 'demolish' ? 0xff8267 : tool === 'move' ? 0xbde778 : 0xa7e6da, 0.15);
    } else if (!pointed && fitsMap(world, { ...hover, width: 1, height: 1 })) {
      this.markFootprint({ ...hover, width: 1, height: 1 }, 0x859c8e, 0.08);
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
