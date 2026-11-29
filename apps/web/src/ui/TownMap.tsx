import { LAND, PLOTS, PLOT_IDS, WORKSHOP, plotBudget } from '@silicon-empire/game-data';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import { scatter } from './map-art';
import { ViewTrail } from './ViewTrail';
import type { DepositKind, ItemType, PlotId } from '@silicon-empire/game-data';
import type { Messages } from '../i18n';

export const DEPOSIT_COLORS: Readonly<Record<DepositKind, string>> = {
  'copper-ore': '#d08a5a', 'quartz-sand': '#e6dcb8', 'iron-ore': '#a47a6c', coal: '#3a3a3e',
  water: '#4a96d2', oil: '#2c241e', 'gas-field': '#b4c8e6', 'gas-well': '#8ea8cc', geyser: '#e8eef0',
};

/** Name of a deposit: the ore it gives, or the source a pump or plant taps. */
export function depositName(t: Messages, kind: DepositKind): string {
  return kind in t.depositNames ? t.depositNames[kind as keyof Messages['depositNames']] : t.items[kind as ItemType];
}

/** Open ground between the plots and roads, where the town draws trees and houses. */
const PARKLAND = [
  { x: 77, y: 6, width: 21, height: 26 }, { x: 0.5, y: 6, width: 6.5, height: 26 }, { x: 40, y: 64.5, width: 24, height: 20 },
  { x: 63, y: 40, width: 4, height: 44 }, { x: 8, y: 80, width: 24, height: 5.5 }, { x: 38, y: 29, width: 37, height: 4 },
];

/** Houses of the town, in the open ground of the north-east and south. */
const HOUSES = [
  [79, 9], [85, 9], [91, 9], [79, 16], [85, 16], [91, 16], [43, 68], [49, 68], [55, 68], [43, 75], [55, 75],
] as const;

function Trees() {
  const trees = PARKLAND.flatMap((zone, index) => {
    const values = scatter(17 + index * 101, 18);
    return Array.from({ length: Math.floor(zone.width * zone.height / 22) }, (_, tree) => ({
      x: zone.x + 1 + (values[(tree * 2) % values.length]! * 997 % 1) * (zone.width - 2),
      y: zone.y + 1 + (values[(tree * 2 + 1) % values.length]! * 991 % 1) * (zone.height - 2),
      r: 0.9 + (values[tree % values.length]! * 13 % 1) * 0.7,
    }));
  }).filter(tree => !HOUSES.some(([x, y]) => Math.abs(tree.x - x - 2) < 3.5 && Math.abs(tree.y - y - 1.5) < 3));
  return (
    <g className="town-trees" aria-hidden="true">
      {trees.map((tree, index) => (
        <g key={index}>
          <circle cx={tree.x + 0.3} cy={tree.y + 0.4} r={tree.r} className="town-tree-shadow" />
          <circle cx={tree.x} cy={tree.y} r={tree.r} className="town-tree" />
          <circle cx={tree.x - tree.r * 0.3} cy={tree.y - tree.r * 0.3} r={tree.r * 0.45} className="town-tree-light" />
        </g>
      ))}
    </g>
  );
}

/** Small factory drawn on the company's plot. */
function FactoryIcon({ x, y }: { x: number; y: number }) {
  return (
    <g className="town-factory" transform={`translate(${x} ${y})`} aria-hidden="true">
      <path d="M0,6 V2.5 L2.5,4 V2.5 L5,4 V2.5 L7.5,4 V0 H9 V6 Z" />
      <rect x="1" y="4.6" width="1.2" height="0.9" className="town-factory-window" />
      <rect x="3.5" y="4.6" width="1.2" height="0.9" className="town-factory-window" />
      <rect x="6" y="4.6" width="1.2" height="0.9" className="town-factory-window" />
    </g>
  );
}

/**
 * Map of Valmont: a highway along the north, a river along the west, roads, houses and parks, the plots for
 * sale and their deposits. With `onEnter`, the company's plot leads into its factory.
 */
export function TownMap({ selected, owned, onSelect, onEnter }: {
  selected: PlotId | null; owned?: PlotId; onSelect?: (plot: PlotId) => void; onEnter?: () => void;
}) {
  const { t } = useI18n();
  return (
    <svg className="town-map" viewBox="0 0 100 86" role="group" aria-label={t.town.map}>
      <defs>
        <pattern id="town-grass" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" className="town-ground" />
          <circle cx="1" cy="1" r=".22" className="town-grass-dot" />
          <circle cx="3" cy="2.6" r=".18" className="town-grass-dot" />
        </pattern>
        <pattern id="town-for-sale" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1" height="2.4" className="town-hatch" />
        </pattern>
        <linearGradient id="town-water" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" className="town-water-deep" />
          <stop offset="1" className="town-water-shallow" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="100" height="86" fill="url(#town-grass)" />
      {/* River, with its banks and ripples. */}
      <path className="town-bank" d="M0,33 C4,40 8.2,46 6.2,56 C4.8,64 8.4,72 6.6,86 H0 Z" />
      <path fill="url(#town-water)" d="M0,34 C3,41 6.6,47 5,56 C3.6,64 7,72 5.4,86 H0 Z" />
      <path className="town-ripple" d="M1.4,44 q1,-.6 2,0 M2,58 q1,-.6 2,0 M1.6,72 q1,-.6 2,0" />
      {/* Highway along the north edge. */}
      <rect x="0" y="0" width="100" height="4.6" className="town-highway" />
      <line x1="0" y1="2.3" x2="100" y2="2.3" className="town-lane" />
      {/* Town roads and the crossroads. */}
      <rect x="34" y="4.6" width="3" height="81.4" className="town-road" />
      <rect x="0" y="34" width="100" height="3" className="town-road" />
      <line x1="35.5" y1="5" x2="35.5" y2="86" className="town-road-line" />
      <line x1="0" y1="35.5" x2="100" y2="35.5" className="town-road-line" />
      <rect x="33.6" y="33.6" width="3.8" height="3.8" className="town-crossroads" />
      <Trees />
      <g className="town-houses" aria-hidden="true">
        {HOUSES.map(([x, y], index) => (
          <g key={index} transform={`translate(${x} ${y})`}>
            <rect x="0" y="1.4" width="4" height="2.6" className={`town-house town-house-${index % 3}`} />
            <path d="M-.4,1.6 L2,0 L4.4,1.6 Z" className="town-roof" />
          </g>
        ))}
      </g>
      {PLOT_IDS.map(id => {
        const { map, deposits } = PLOTS[id];
        const mine = id === owned;
        const state = mine ? ' town-plot-owned' : id === selected ? ' town-plot-selected' : '';
        const press = mine && onEnter ? onEnter : onSelect ? () => onSelect(id) : undefined;
        return (
          <g key={id}>
            <rect
              x={map.x} y={map.y} width={map.width} height={map.height} rx="1.5"
              className={`town-plot${state}`}
              role={press ? 'button' : undefined}
              aria-label={mine && onEnter ? `${t.town.plots[id].name} · ${t.maps.enterFactory}` : t.town.plots[id].name}
              aria-pressed={onSelect ? selected === id : undefined}
              tabIndex={press ? 0 : undefined}
              onClick={press}
              onKeyDown={press ? event => { if (event.key === 'Enter' || event.key === ' ') press(); } : undefined}
            />
            {!mine && <rect x={map.x} y={map.y} width={map.width} height={map.height} rx="1.5" fill="url(#town-for-sale)" className="town-plot-hatch" />}
            {mine && <FactoryIcon x={map.x + map.width / 2 - 4.5} y={map.y + map.height / 2 - 9} />}
            {deposits.map((deposit, index) => {
              const cx = map.x + 2 + (deposit.x / (LAND.parcelSize * 3)) * (map.width - 4);
              const cy = map.y + 2 + (deposit.y / (LAND.parcelSize * 3)) * (map.height - 4);
              return (
                <g key={index} className="town-deposit" aria-hidden="true">
                  <circle cx={cx} cy={cy} r="2.6" fill={DEPOSIT_COLORS[deposit.ore]} className="town-deposit-glow" />
                  <path d={`M${cx - 1.5},${cy + 1} L${cx - 0.6},${cy - 1.2} L${cx + 0.7},${cy - 1.4} L${cx + 1.6},${cy + 0.2} L${cx + 0.8},${cy + 1.3} Z`} fill={DEPOSIT_COLORS[deposit.ore]} className="town-deposit-rock" />
                </g>
              );
            })}
            <text x={map.x + map.width / 2} y={map.y + map.height / 2 + (mine ? 2.5 : 0)} className="town-plot-label">{t.town.plots[id].short}</text>
          </g>
        );
      })}
      <g className="town-compass" transform="translate(96.5 83) scale(.75)" aria-hidden="true">
        <circle r="3" />
        <path d="M0,-2.4 L1,0.6 L0,0 L-1,0.6 Z" />
        <text y="-3.6">N</text>
      </g>
      <text x="9" y="84" className="town-name" aria-hidden="true">Valmont</text>
    </svg>
  );
}

/** What a plot offers: size, price, traits and deposits. */
export function PlotDetails({ plot }: { plot: PlotId }) {
  const { t, money } = useI18n();
  const { parcels, priceCents, traits, deposits } = PLOTS[plot];
  return (
    <div className="plot-details">
      <h3>{t.town.plots[plot].name}</h3>
      <p>{t.town.plots[plot].description}</p>
      <dl className="machine-stats">
        <div><dt>{t.town.size}</dt><dd>{t.town.parcels(parcels.length, parcels.length * LAND.parcelSize * LAND.parcelSize)}</dd></div>
        <div><dt>{t.town.price}</dt><dd>{money(priceCents)}</dd></div>
      </dl>
      <ul className="stock-list" aria-label={t.town.traits}>
        {traits.length === 0 && <li><span>{t.town.noTrait}</span></li>}
        {traits.map(trait => <li key={trait}><span>{t.town.traitNames[trait]}</span><span>{t.town.traitEffects[trait]}</span></li>)}
        {deposits.map((deposit, index) => (
          <li key={index}><span>{depositName(t, deposit.ore)}</span><span>{t.town.purities[deposit.purity]}</span></li>
        ))}
      </ul>
    </div>
  );
}

/** Start of a new game: choose and buy a plot, then build on it. */
export function PlotPicker({ career, onBuy, onCancel }: { career: boolean; onBuy: (plot: PlotId) => void; onCancel: () => void }) {
  const { t, money } = useI18n();
  const [plot, setPlot] = useState<PlotId>('workshop');
  const budget = (career ? 0 : WORKSHOP.initialCapitalCents) + plotBudget(career);
  return (
    <Dialog wide title={t.town.pickTitle} onDismiss={onCancel}
      actions={<>
        <button type="button" className="button" onClick={onCancel}>{t.common.cancel}</button>
        <button type="button" className="button button-primary" onClick={() => onBuy(plot)}>{t.town.buy(money(PLOTS[plot].priceCents))}</button>
      </>}
    >
      <p>{career ? t.town.pickIntroCareer(money(budget)) : t.town.pickIntro(money(budget))}</p>
      <div className="town-layout">
        <TownMap selected={plot} onSelect={setPlot} />
        <PlotDetails plot={plot} />
      </div>
    </Dialog>
  );
}

/** Town view during a game: the company's plot among the others, a way into the factory and out to the world. */
export function TownPanel({ plot, career, onWorld, onFactory }: {
  plot: PlotId; career: boolean; onWorld: () => void; onFactory: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog wide title={t.town.title} onDismiss={onFactory}
      actions={<>
        {career && <button type="button" className="button" onClick={onWorld}>{t.maps.openWorld}</button>}
        <button type="button" className="button button-primary" onClick={onFactory}>{t.maps.enterFactory}</button>
      </>}
    >
      <ViewTrail current="town" career={career} onWorld={onWorld} onFactory={onFactory} />
      <p>{t.town.intro}</p>
      <div className="town-layout">
        <TownMap selected={null} owned={plot} onEnter={onFactory} />
        <PlotDetails plot={plot} />
      </div>
    </Dialog>
  );
}
