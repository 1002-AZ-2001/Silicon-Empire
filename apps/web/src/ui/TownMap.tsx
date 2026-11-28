import { LAND, PLOTS, PLOT_IDS, WORKSHOP, plotBudget } from '@silicon-empire/game-data';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { PlotId } from '@silicon-empire/game-data';

const ORE_COLORS = { 'copper-ore': '#d08a5a', 'quartz-sand': '#e6dcb8', 'iron-ore': '#9a6f62' } as const;

/** Map of the town: a highway along the north, a river along the west, the plots and their deposits. */
export function TownMap({ selected, owned, onSelect }: { selected: PlotId | null; owned?: PlotId; onSelect?: (plot: PlotId) => void }) {
  const { t } = useI18n();
  return (
    <svg className="town-map" viewBox="0 0 100 86" role="group" aria-label={t.town.map}>
      <rect x="0" y="0" width="100" height="86" className="town-ground" />
      <rect x="0" y="0" width="100" height="4" className="town-highway" />
      <rect x="0" y="36" width="5" height="50" className="town-river" />
      <rect x="34" y="4" width="3" height="82" className="town-road" />
      <rect x="0" y="34" width="100" height="3" className="town-road" />
      {PLOT_IDS.map(id => {
        const { map, deposits } = PLOTS[id];
        const state = id === owned ? ' town-plot-owned' : id === selected ? ' town-plot-selected' : '';
        return (
          <g key={id}>
            <rect
              x={map.x} y={map.y} width={map.width} height={map.height} rx="1.5"
              className={`town-plot${state}`}
              role={onSelect ? 'button' : undefined}
              aria-label={t.town.plots[id].name}
              aria-pressed={onSelect ? selected === id : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onClick={onSelect ? () => onSelect(id) : undefined}
              onKeyDown={onSelect ? event => { if (event.key === 'Enter' || event.key === ' ') onSelect(id); } : undefined}
            />
            {deposits.map((deposit, index) => (
              <circle
                key={index} r="1.6" fill={ORE_COLORS[deposit.ore]}
                cx={map.x + 2 + (deposit.x / (LAND.parcelSize * 3)) * (map.width - 4)}
                cy={map.y + 2 + (deposit.y / (LAND.parcelSize * 3)) * (map.height - 4)}
              />
            ))}
            <text x={map.x + map.width / 2} y={map.y + map.height / 2} className="town-plot-label">{t.town.plots[id].short}</text>
          </g>
        );
      })}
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
          <li key={index}><span>{t.items[deposit.ore]}</span><span>{t.town.purities[deposit.purity]}</span></li>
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

/** Town view during a game: the company's plot among the others. */
export function TownPanel({ plot, onClose }: { plot: PlotId; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Dialog wide title={t.town.title} onDismiss={onClose} actions={<button type="button" className="button" onClick={onClose}>{t.tutorial.close}</button>}>
      <p>{t.town.intro}</p>
      <div className="town-layout">
        <TownMap selected={null} owned={plot} />
        <PlotDetails plot={plot} />
      </div>
    </Dialog>
  );
}
