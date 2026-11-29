import { ITEM_TYPES } from '@silicon-empire/game-data';
import { alternateUnlocked, factoryBalance, machineRecipe, orderableItems, planProduction, producersOf } from '@silicon-empire/simulation';
import { useState } from 'react';
import { ITEM_ART } from '../art/items';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { ComponentMachine, ItemType, MachineLevel } from '@silicon-empire/game-data';
import type { World } from '@silicon-empire/simulation';
import type { WorkshopControls } from '../game/controls';

const LEVELS: readonly MachineLevel[] = [1, 2, 3];

/** Target rate in, machines, clock speeds, purchases and power out. */
function Calculator({ world }: { world: World }) {
  const { t, number } = useI18n();
  const producers = producersOf(world);
  const targets = ITEM_TYPES.filter(item => producers.has(item));
  const [target, setTarget] = useState<ItemType | undefined>(targets[0]);
  const [rate, setRate] = useState(10);
  const [level, setLevel] = useState<MachineLevel>(1);
  const [alternates, setAlternates] = useState<readonly ComponentMachine[]>([]);
  const [make, setMake] = useState<readonly ItemType[]>([]);
  if (!target) return <p className="placement-status">{t.planner.empty}</p>;
  const plan = planProduction(world, target, rate, { alternates, make, level });
  const orderable = orderableItems(world.progress);
  // Items the plan could make instead of buying, and alternatives the plan's machines could run.
  const makeable = ITEM_TYPES.filter(item => item !== target && producers.has(item) && orderable.has(item) &&
    (plan.purchases.some(line => line.item === item) || make.includes(item)));
  const switchable = [...new Set(plan.steps.map(step => step.type))]
    .filter((type): type is ComponentMachine => alternates.includes(type as ComponentMachine) || alternateUnlocked(world.progress, world.research, type as ComponentMachine))
    .filter(type => producersOf(world, { alternates: [type] }).get(plan.steps.find(step => step.type === type)!.item)?.alternate);
  const toggle = <T,>(list: readonly T[], value: T) => list.includes(value) ? list.filter(other => other !== value) : [...list, value];
  const rateText = (value: number) => t.cadence.perMinute(number(value, 2));
  return (
    <>
      <p className="order-hint">{t.planner.calcHint}</p>
      <div className="planner-form">
        <label>
          <span>{t.planner.target}</span>
          <select value={target} onChange={event => setTarget(event.target.value as ItemType)}>
            {targets.map(item => <option key={item} value={item}>{t.items[item]}</option>)}
          </select>
        </label>
        <label>
          <span>{t.planner.rate}</span>
          <input type="number" min={0.1} max={10_000} step={0.1} value={rate} onChange={event => setRate(Math.max(0, Number(event.target.value) || 0))} />
        </label>
        <label>
          <span>{t.planner.level}</span>
          <select value={level} onChange={event => setLevel(Number(event.target.value) as MachineLevel)}>
            {LEVELS.map(value => <option key={value} value={value}>Mk{value}</option>)}
          </select>
        </label>
      </div>
      {switchable.length > 0 && (
        <fieldset className="planner-options">
          <legend>{t.planner.alternates}</legend>
          {switchable.map(type => (
            <label key={type}>
              <input type="checkbox" checked={alternates.includes(type)} onChange={() => setAlternates(toggle(alternates, type))} />
              {t.machines[type].name} · {t.cadence.names[type]}
            </label>
          ))}
        </fieldset>
      )}
      {makeable.length > 0 && (
        <fieldset className="planner-options">
          <legend>{t.planner.make}</legend>
          {makeable.map(item => (
            <label key={item}>
              <input type="checkbox" checked={make.includes(item)} onChange={() => setMake(toggle(make, item))} />
              {t.items[item]}
            </label>
          ))}
        </fieldset>
      )}
      <table className="market-table planner-table" aria-label={t.planner.calculator}>
        <thead>
          <tr>
            <th scope="col">{t.planner.machine}</th>
            <th scope="col">{t.planner.need}</th>
            <th scope="col">{t.planner.count}</th>
            <th scope="col">{t.planner.clock}</th>
            <th scope="col">{t.planner.power}</th>
          </tr>
        </thead>
        <tbody>
          {plan.steps.map(step => (
            <tr key={step.item}>
              <th scope="row">
                <img src={ITEM_ART[step.item]} alt="" /> {t.machines[step.type].name}{step.alternate ? ` · ${t.cadence.names[step.type as ComponentMachine]}` : ''}
              </th>
              <td>{rateText(step.perMinute)} {t.items[step.item]}</td>
              <td>{step.count} ({number(step.exact, 2)})</td>
              <td>{step.clock}&#8201;%</td>
              <td>{t.cadence.power(step.powerKw)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="placement-status"><strong>{t.planner.totalPower(plan.powerKw)}</strong></p>
      {plan.purchases.length > 0 && (
        <>
          <h4 className="inspector-subtitle">{t.planner.purchases}</h4>
          <ul className="stock-list" aria-label={t.planner.purchases}>
            {plan.purchases.map(line => (
              <li key={line.item}>
                <img src={ITEM_ART[line.item]} alt="" />
                <span>{t.items[line.item]}</span>
                <strong className={line.available ? undefined : 'text-error'}>
                  {rateText(line.perMinute)}{line.available ? '' : ` · ${t.planner.unavailable}`}
                </strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** What the layout shown makes and uses per minute, nominal and measured. */
function Balance({ world, controls }: { world: World; controls: WorkshopControls }) {
  const { t, number } = useI18n();
  const rows = factoryBalance(world);
  if (rows.length === 0) return <p className="placement-status">{t.planner.empty}</p>;
  // Measured output of the machines making each item over the last minute.
  const measured = new Map<ItemType, number | null>();
  for (const machine of world.machines) {
    const output = machineRecipe(world, machine)?.output;
    if (!output) continue;
    const rate = controls.measuredRate(machine.id);
    const previous = measured.get(output);
    measured.set(output, rate === null || previous === null ? null : (previous ?? 0) + rate);
  }
  const rateText = (value: number) => number(value, 1);
  return (
    <>
      <p className="order-hint">{t.planner.balanceHint}</p>
      <table className="market-table planner-table" aria-label={t.planner.balance}>
        <thead>
          <tr>
            <th scope="col">{t.planner.target}</th>
            <th scope="col">{t.planner.produced}</th>
            <th scope="col">{t.planner.measured}</th>
            <th scope="col">{t.planner.consumed}</th>
            <th scope="col">{t.planner.net}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const net = row.produced - row.consumed;
            const real = measured.get(row.item);
            return (
              <tr key={row.item}>
                <th scope="row"><img src={ITEM_ART[row.item]} alt="" /> {t.items[row.item]}</th>
                <td>{rateText(row.produced)}</td>
                <td>{real === undefined ? '—' : real === null ? t.cadence.measuring : rateText(real)}</td>
                <td>{rateText(row.consumed)}</td>
                <td className={net < -1e-9 ? 'text-error' : undefined}>{net > 0 ? '+' : ''}{rateText(net)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

export function PlannerPanel({ world, controls, onClose }: { world: World; controls: WorkshopControls; onClose: () => void }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'calculator' | 'balance'>('calculator');
  return (
    <Dialog wide title={t.planner.title} onDismiss={onClose} actions={<button type="button" className="button" onClick={onClose}>{t.planner.close}</button>}>
      <div className="tool-tabs" role="tablist" aria-label={t.planner.title}>
        {(['calculator', 'balance'] as const).map(value => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className="tool-tab" onClick={() => setTab(value)}>
            {t.planner[value]}
          </button>
        ))}
      </div>
      {tab === 'calculator' ? <Calculator world={world} /> : <Balance world={world} controls={controls} />}
    </Dialog>
  );
}
