import { LAND, MACHINES } from '@silicon-empire/game-data';
import { footprintOf, inventoryTotal, machineAt, nominalRate, ownedBounds, parcelBounds, powerUse, productionStatus } from '@silicon-empire/simulation';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { useI18n } from '../i18n';
import { categoryOf } from '../ui/ConstructionBar';
import { DATA_VIEWS } from './controls';
import type { World } from '@silicon-empire/simulation';
import type { WorkshopControls } from './controls';
import type { WorkshopScene } from './workshop-scene';

/** Colours of the building categories, as in the construction bar. */
const CATEGORY_COLORS: Record<string, string> = {
  logistics: '#2f80c9', production: '#e07b24', fluids: '#1aa3a3', energy: '#e3b21b', rooms: '#9b5bc9',
};

/** Name, state and rate of the building under the pointer, next to it on the map. */
export function MapTooltip({ world, controls, scene }: { world: World; controls: WorkshopControls; scene: WorkshopScene | null }) {
  const { t, number } = useI18n();
  const hover = useStore(controls.store, state => state.hover);
  const upper = useStore(controls.store, state => state.upper);
  const tool = useStore(controls.store, state => state.tool);
  // Only while inspecting: building tools show their own preview.
  const machine = hover && tool === 'inspect' ? machineAt(world, hover, upper) : undefined;
  if (!machine || !scene) return null;
  const { x, y, width, height } = footprintOf(machine);
  const point = scene.screenOfTile({ x: x + width / 2 - 0.5, y: y + height / 2 - 0.5 }, 1.2);
  if (!point) return null;
  const rate = nominalRate(world, machine);
  const status = rate === null ? null : productionStatus(world, machine.id);
  const stock = MACHINES[machine.type].capacity > 0 ? inventoryTotal(world.stocks[machine.id] ?? {}) : null;
  const use = world.utilities.enabled ? powerUse(machine) : 0;
  return (
    <div className="map-tooltip" style={{ left: point.x, top: point.y }} role="tooltip">
      <strong>{t.machines[machine.type].name}{(machine.level ?? 1) > 1 ? ` · Mk${machine.level}` : ''}</strong>
      {status && <span className={`production-${status}`}>{t.production.status[status]}</span>}
      {rate !== null && <span>{t.cadence.perMinute(number(rate, 1))}</span>}
      {stock !== null && <span>{t.inspector.stock} · {stock}</span>}
      {use > 0 && <span>{t.power.use(use)}</span>}
    </div>
  );
}

/** Choice of the data view drawn over the map, with its legend. */
export function DataViewSwitch({ controls, ready }: { controls: WorkshopControls; ready: boolean }) {
  const { t } = useI18n();
  const view = useStore(controls.store, state => state.dataView);
  const labels = { none: t.viewport.none, power: t.viewport.power, production: t.viewport.production };
  return (
    <div className="data-views">
      <div className="data-switch" role="group" aria-label={t.viewport.layers}>
        {DATA_VIEWS.map(option => (
          <button key={option} type="button" className="data-button" aria-pressed={view === option} disabled={!ready}
            onClick={() => controls.store.setState({ dataView: option })}>{labels[option]}</button>
        ))}
      </div>
      {view !== 'none' && (
        <ul className="data-legend" aria-label={t.viewport.layers}>
          <li><i style={{ background: '#4caf50' }} />{t.viewport.legendOk}</li>
          <li><i style={{ background: '#f0b24a' }} />{t.viewport.legendShort}</li>
          <li><i style={{ background: '#e53935' }} />{t.viewport.legendOff}</li>
          {view === 'power' && <li><i style={{ background: '#2f80c9' }} />{t.viewport.legendSource}</li>}
        </ul>
      )}
    </div>
  );
}

const SIZE = 156;

/** Part of the map the minimap shows: the owned land and one parcel around it, as a square. */
function minimapFrame(world: World) {
  const owned = ownedBounds(world);
  const margin = LAND.parcelSize;
  const left = Math.max(0, owned.x - margin);
  const top = Math.max(0, owned.y - margin);
  const side = Math.max(Math.min(world.columns, owned.x + owned.width + margin) - left, Math.min(world.rows, owned.y + owned.height + margin) - top);
  return { left, top, scale: SIZE / side };
}

/** The land seen from above: parcels, buildings by category and the part on screen; a click moves the view there. */
export function Minimap({ world, controls }: { world: World; controls: WorkshopControls }) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useStore(controls.store, state => state.viewArea);
  const { left, top, scale } = minimapFrame(world);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const at = (x: number, y: number) => [(x - left) * scale, (y - top) * scale] as const;
    context.fillStyle = '#9fc98a';
    context.fillRect(0, 0, SIZE, SIZE);
    context.fillStyle = '#d3dcd7';
    for (const parcel of world.parcels) {
      const bounds = parcelBounds(parcel);
      context.fillRect(...at(bounds.x, bounds.y), bounds.width * scale, bounds.height * scale);
    }
    for (const machine of world.machines) {
      const { x, y, width, height } = footprintOf(machine);
      context.fillStyle = CATEGORY_COLORS[categoryOf(machine.type) ?? ''] ?? '#56645d';
      context.fillRect(...at(x, y), Math.max(2, width * scale), Math.max(2, height * scale));
    }
    if (area && area.length === 4) {
      context.strokeStyle = '#1f2d27';
      context.lineWidth = 1.5;
      context.beginPath();
      area.forEach((corner, index) => (index === 0 ? context.moveTo : context.lineTo).call(context, ...at(corner.x, corner.y)));
      context.closePath();
      context.stroke();
    }
  }, [world.machines, world.parcels, area, left, top, scale]);

  return (
    <canvas
      ref={canvas}
      className="minimap"
      width={SIZE}
      height={SIZE}
      role="img"
      aria-label={t.viewport.minimap}
      title={t.viewport.minimapHint}
      onClick={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = left + (event.clientX - bounds.left) * SIZE / bounds.width / scale;
        const y = top + (event.clientY - bounds.top) * SIZE / bounds.height / scale;
        if (x >= 0 && y >= 0 && x <= world.columns && y <= world.rows) controls.store.setState({ focus: { x, y } });
      }}
    />
  );
}
