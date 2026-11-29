import { WORKSHOP } from '@silicon-empire/game-data';
import * as THREE from 'three';

/** Pixels per tile at zoom 100 %, as in the 2D view before v0.32.0. */
export const PIXELS_PER_TILE = WORKSHOP.tileSize;
export const MIN_ZOOM = 0.38;
export const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 1.25;
/** Isometric pitch: the classic angle whose tiles are twice as wide as tall on screen. */
const ISO_PITCH = Math.atan(1 / Math.SQRT2);
const DISTANCE = 400;

export interface ScreenPoint { x: number; y: number }

/**
 * Orthographic camera over the workshop. One world unit is one tile, x to the east and z to the south.
 * The isometric view looks down at ISO_PITCH from one of four corners; the top view looks straight down,
 * north up for the first quarter turn, with exactly PIXELS_PER_TILE × zoom pixels per tile.
 */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, DISTANCE * 2);
  /** Ground point at the centre of the screen. */
  readonly target = new THREE.Vector3();
  zoom = 1;
  /** Quarter turns of the view, clockwise from the start. */
  turn = 0;
  top = false;
  /** Extra turn in radians, for a view that slowly circles (main menu). */
  spin = 0;
  width = 1;
  height = 1;
  private readonly raycaster = new THREE.Raycaster();

  /** Angle, from the north, of the ground direction that points up the screen. */
  private yaw(): number {
    return (this.turn * 90 + (this.top ? 0 : 45)) * Math.PI / 180 + this.spin;
  }

  private pitch(): number {
    return this.top ? Math.PI / 2 : ISO_PITCH;
  }

  /** Ground direction pointing up the screen, and the one pointing right. */
  screenAxes(): { up: THREE.Vector3; right: THREE.Vector3 } {
    const yaw = this.yaw();
    return {
      up: new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)),
      right: new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)),
    };
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.update();
  }

  update() {
    const scale = PIXELS_PER_TILE * this.zoom;
    this.camera.left = -this.width / (2 * scale);
    this.camera.right = this.width / (2 * scale);
    this.camera.top = this.height / (2 * scale);
    this.camera.bottom = -this.height / (2 * scale);
    const { up } = this.screenAxes();
    const pitch = this.pitch();
    // Behind the target, opposite to the screen's up direction, and above it.
    this.camera.position.copy(this.target)
      .addScaledVector(up, -Math.cos(pitch) * DISTANCE)
      .add(new THREE.Vector3(0, Math.sin(pitch) * DISTANCE, 0));
    this.camera.up.copy(up);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Point where the ray under a screen point meets the horizontal plane at `height`. */
  groundAt(point: ScreenPoint, height = 0): THREE.Vector3 {
    const ndc = new THREE.Vector2(point.x / this.width * 2 - 1, -(point.y / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
    return this.raycaster.ray.intersectPlane(plane, new THREE.Vector3()) ?? this.target.clone();
  }

  /** Screen point of a world position. */
  screenOf(position: THREE.Vector3): ScreenPoint {
    const projected = position.clone().project(this.camera);
    return { x: (projected.x + 1) / 2 * this.width, y: (1 - projected.y) / 2 * this.height };
  }

  /** Moves the view by a screen distance in pixels, as if dragging the ground. */
  panPixels(dx: number, dy: number) {
    const { up, right } = this.screenAxes();
    const scale = PIXELS_PER_TILE * this.zoom;
    // A screen pixel up the screen covers more ground when the view is tilted.
    this.target.addScaledVector(right, dx / scale).addScaledVector(up, -dy / scale / Math.sin(this.pitch()));
  }

  /**
   * Keeps the view on the map and its scenery. The top view keeps the bounds of the 2D view: the map
   * edge stops `margin` tiles inside the screen.
   */
  clamp(columns: number, rows: number, margin: number) {
    const scale = PIXELS_PER_TILE * this.zoom;
    const axis = (coordinate: number, size: number, viewport: number) => {
      const half = size / 2;
      const range = Math.max(0, half + margin - (this.top ? viewport / (2 * scale) : 0));
      return Math.min(half + range, Math.max(half - range, coordinate));
    };
    const sideways = this.top && this.turn % 2 === 1;
    this.target.x = axis(this.target.x, columns, sideways ? this.height : this.width);
    this.target.z = axis(this.target.z, rows, sideways ? this.width : this.height);
    this.target.y = 0;
  }

  setZoom(zoom: number) {
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  }
}
