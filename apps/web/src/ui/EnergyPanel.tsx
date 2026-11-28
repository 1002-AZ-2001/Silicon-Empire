import { ENERGY, TIME } from '@silicon-empire/game-data';
import { powerOf, solarPercent } from '@silicon-empire/simulation';
import { useRef } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { WorkshopControls } from '../game/controls';
import type { World } from '@silicon-empire/simulation';

interface Sample { readonly tick: number; readonly demandKw: number; readonly supplyKw: number }

const MINUTE_TICKS = 60 * TIME.ticksPerSecond;

/** Polyline of a series over the last minute, scaled to the panel's chart. */
function line(samples: readonly Sample[], value: (sample: Sample) => number, top: number, now: number): string {
  return samples.map(sample => {
    const x = 300 * (1 - (now - sample.tick) / MINUTE_TICKS);
    const y = 60 - 56 * value(sample) / top;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

/** Every network of the layout shown: sources, demand, storage, breaker, and the last minute of supply and demand. */
export function EnergyPanel({ world, controls, onClose }: { world: World; controls: WorkshopControls; onClose: () => void }) {
  const { t } = useI18n();
  const { networks, machineNetwork } = powerOf(world);
  const samples = useRef<Sample[]>([]);
  const demandKw = networks.reduce((total, network) => total + network.demandKw, 0);
  const supplyKw = networks.reduce((total, network) => total + network.supplyKw + [...network.dischargeKw.values()].reduce((sum, kw) => sum + kw, 0), 0);
  const history = samples.current;
  const last = history[history.length - 1];
  if (last && world.tick < last.tick) history.length = 0;
  if (!last || world.tick - last.tick >= TIME.ticksPerSecond / 2) {
    history.push({ tick: world.tick, demandKw, supplyKw });
    while (history.length > 1 && (history[0]?.tick ?? 0) < world.tick - MINUTE_TICKS) history.shift();
  }
  const top = Math.max(10, ...history.map(sample => Math.max(sample.demandKw, sample.supplyKw)));
  const tripped = world.energy.trippedUntil > world.tick;
  const firstMachine = (index: number) => world.machines.find(machine => machineNetwork.get(machine.id) === index);

  return (
    <Dialog wide title={t.energy.title} onDismiss={onClose} actions={<button type="button" className="button" onClick={onClose}>{t.tutorial.close}</button>}>
      <p>{t.energy.intro(ENERGY.breaker.overloadPercent)}</p>
      <p className="placement-status">{t.energy.sun(solarPercent(world.tick))}</p>
      {tripped && <p className="order-hint text-error">{t.power.tripped}</p>}
      <svg className="energy-chart" viewBox="0 0 300 64" role="img" aria-label={t.energy.chart}>
        <polyline points={line(history, sample => sample.supplyKw, top, world.tick)} className="energy-supply" />
        <polyline points={line(history, sample => sample.demandKw, top, world.tick)} className="energy-demand" />
      </svg>
      <p className="order-hint"><span className="energy-key energy-supply-key" /> {t.energy.supplyKey} · <span className="energy-key energy-demand-key" /> {t.energy.demandKey}</p>
      {networks.length === 0 ? <p className="placement-status">{t.energy.none}</p> : (
        <table className="market-table" aria-label={t.energy.networks}>
          <thead>
            <tr>
              <th scope="col">{t.energy.network}</th>
              <th scope="col">{t.energy.demand}</th>
              <th scope="col">{t.energy.supply}</th>
              <th scope="col">{t.energy.solar}</th>
              <th scope="col">{t.energy.storage}</th>
              <th scope="col">{t.energy.coverage}</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {networks.map((network, index) => (
              <tr key={index} aria-label={t.energy.networkName(index + 1)}>
                <th scope="row">{t.energy.networkName(index + 1)}</th>
                <td>{network.demandKw}&#8201;kW</td>
                <td>{network.supplyKw}&#8201;kW</td>
                <td>{network.solarKw}&#8201;kW</td>
                <td>{network.capacityKwh > 0 ? `${Math.floor(network.storedKwh)} / ${network.capacityKwh} kWh` : '—'}</td>
                <td className={network.ratio < 1 ? 'market-low' : 'market-even'}>{Math.floor(network.ratio * 100)}&#8201;%</td>
                <td>
                  <button type="button" className="button" onClick={() => {
                    const machine = firstMachine(index);
                    if (machine) controls.store.setState({ tool: 'inspect', selectedId: machine.id });
                    onClose();
                  }}>{t.energy.show}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Dialog>
  );
}
