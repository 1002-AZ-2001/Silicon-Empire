import { describe, expect, it } from 'vitest';
import { CameraRig, PIXELS_PER_TILE } from './camera';

function rig(top: boolean, turn = 0): CameraRig {
  const camera = new CameraRig();
  camera.top = top;
  camera.turn = turn;
  camera.target.set(32, 0, 32);
  camera.resize(1000, 600);
  return camera;
}

describe('caméra de la vue 3D', () => {
  it('vise le centre de l’écran dans toutes les vues et tous les quarts de tour', () => {
    for (const top of [false, true]) {
      for (const turn of [0, 1, 2, 3]) {
        const ground = rig(top, turn).groundAt({ x: 500, y: 300 });
        expect(ground.x).toBeCloseTo(32);
        expect(ground.z).toBeCloseTo(32);
      }
    }
  });

  it('garde en vue de dessus l’échelle de la carte 2D : 32 pixels par case, nord en haut', () => {
    const camera = rig(true);
    const east = camera.groundAt({ x: 500 + PIXELS_PER_TILE, y: 300 });
    const south = camera.groundAt({ x: 500, y: 300 + PIXELS_PER_TILE });
    expect(east.x).toBeCloseTo(33);
    expect(east.z).toBeCloseTo(32);
    expect(south.x).toBeCloseTo(32);
    expect(south.z).toBeCloseTo(33);
    camera.setZoom(2);
    camera.update();
    expect(camera.groundAt({ x: 500 + PIXELS_PER_TILE, y: 300 }).x).toBeCloseTo(32.5);
  });

  it('déplace la caméra d’autant de pixels que demandé : le sol glisse d’autant à l’écran', () => {
    for (const top of [false, true]) {
      for (const turn of [0, 1, 2, 3]) {
        const camera = rig(top, turn);
        const before = camera.groundAt({ x: 400, y: 250 });
        camera.panPixels(40, -25);
        camera.update();
        const screen = camera.screenOf(before);
        expect(screen.x).toBeCloseTo(360);
        expect(screen.y).toBeCloseTo(275);
      }
    }
  });

  it('borne le zoom et garde la vue sur la carte et son décor', () => {
    const camera = rig(false);
    camera.setZoom(10);
    expect(camera.zoom).toBe(2.5);
    camera.setZoom(0.01);
    expect(camera.zoom).toBe(0.38);
    camera.target.set(500, 0, -500);
    camera.clamp(64, 64, 8);
    expect(camera.target.x).toBe(72);
    expect(camera.target.z).toBe(-8);
  });
});
