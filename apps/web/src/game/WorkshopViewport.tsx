import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useI18n } from '../i18n';
import { Icon } from '../ui/shared';
import { DataViewSwitch, MapTooltip, Minimap } from './MapOverlays';
import { MAX_ZOOM, MIN_ZOOM, WorkshopScene, ZOOM_STEP } from './workshop-scene';
import type { Simulation, World } from '@silicon-empire/simulation';
import type { WorkshopControls } from './controls';

export default function WorkshopViewport({ simulation, controls, name, view }: {
  simulation: Simulation;
  controls: WorkshopControls;
  name: string;
  /** The layout shown: the home workshop or a site abroad. */
  view: World;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const scene = useRef<WorkshopScene | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const { t } = useI18n();
  const hover = useStore(controls.store, state => state.hover);
  const zoom = useStore(controls.store, state => state.zoom);
  const topView = useStore(controls.store, state => state.topView);
  const { columns, rows, parcels } = simulation.getSnapshot();
  const onGrid = hover && hover.x >= 0 && hover.y >= 0 && hover.x < columns && hover.y < rows;

  useEffect(() => {
    const parent = mount.current;
    if (!parent) return;
    let active = true;
    const workshop = new WorkshopScene(simulation, controls, () => {
      if (active) setReady(true);
    });
    scene.current = workshop;
    workshop.mount(parent).catch((error: unknown) => {
      // Without WebGL the map cannot be drawn: say so rather than show an empty map.
      console.error(error);
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      scene.current = null;
      workshop.dispose();
    };
  }, [simulation, controls]);

  useEffect(() => {
    if (ready) scene.current?.canvas?.setAttribute('aria-label', t.viewport.grid);
  }, [ready, t]);

  return (
    <section className="map-panel" aria-label={t.viewport.map}>
      <div className="map-surface">
        <div className="canvas-container" ref={mount} />
        {!ready && <div className={failed ? 'map-loading text-error' : 'map-loading'} role={failed ? 'alert' : 'status'}>{failed ? t.viewport.webglError : t.viewport.loading}</div>}
        <header className="map-overlay">
          <h1>{name}</h1>
          <div className="zoom-panel" role="group" aria-label={t.viewport.camera}>
            <button
              className="icon-button"
              type="button"
              title={t.viewport.turnLeft}
              aria-label={t.viewport.turnLeft}
              disabled={!ready}
              onClick={() => controls.turnView(-1)}
            ><span className="turn-icon turn-left"><Icon name="rotate" /></span></button>
            <button
              className="icon-button"
              type="button"
              title={t.viewport.turnRight}
              aria-label={t.viewport.turnRight}
              disabled={!ready}
              onClick={() => controls.turnView(1)}
            ><Icon name="rotate" /></button>
            <button
              className="icon-button"
              type="button"
              title={`${t.viewport.topView} (V)`}
              aria-label={t.viewport.topView}
              aria-pressed={topView}
              aria-keyshortcuts="V"
              disabled={!ready}
              onClick={controls.toggleTopView}
            ><Icon name="grid" /></button>
            <button
              className="icon-button"
              type="button"
              title={t.viewport.zoomOut}
              aria-label={t.viewport.zoomOut}
              disabled={!ready || zoom <= MIN_ZOOM}
              onClick={() => scene.current?.zoomBy(1 / ZOOM_STEP)}
            ><Icon name="minus" /></button>
            <output className="zoom-value" aria-label={t.viewport.zoom}>{Math.round(zoom * 100)}&#8201;%</output>
            <button
              className="icon-button"
              type="button"
              aria-label={t.viewport.zoomIn}
              title={t.viewport.zoomIn}
              disabled={!ready || zoom >= MAX_ZOOM}
              onClick={() => scene.current?.zoomBy(ZOOM_STEP)}
            ><Icon name="plus" /></button>
            <button
              className="icon-button recenter"
              type="button"
              title={t.viewport.recenter}
              aria-label={t.viewport.recenter}
              disabled={!ready}
              onClick={() => scene.current?.resetView()}
            ><Icon name="target" /></button>
          </div>
        </header>
        {ready && <MapTooltip world={view} controls={controls} scene={scene.current} />}
        <DataViewSwitch controls={controls} ready={ready} />
        {ready && <Minimap world={view} controls={controls} />}
      </div>

      <div className="map-status">
        <span><Icon name="grid" /> {t.land.owned(parcels.length)}</span>
        <span aria-label={t.viewport.hovered}>{onGrid ? `X ${hover.x + 1} / Y ${hover.y + 1}` : 'X — / Y —'}</span>
      </div>
    </section>
  );
}
