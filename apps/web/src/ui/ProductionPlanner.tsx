import { DEFAULT_CADENCE, PRODUCTION_CADENCES, TIME } from '@silicon-empire/game-data';
import { MINUTE_TICKS, diagnoseProduction, planProduction, productionOptions } from '@silicon-empire/simulation';
import { useRef, useState } from 'react';
import { ITEM_ART } from '../art/items';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { ItemType, ProductionCadence, RegionId } from '@silicon-empire/game-data';
import type { Inventory, ProductionOption, World } from '@silicon-empire/simulation';
import type { WorkshopControls } from '../game/controls';

interface OutputSample {
  readonly tick: number;
  readonly counts: Partial<Record<RegionId | 'home', Inventory>>;
}

/** Sample finished items once per simulated second, even with the planner closed. */
export function useProductionSample(company: World): OutputSample | undefined {
  const samples = useRef<OutputSample[]>([]).current;
  const last = samples.at(-1);
  if (!last || company.tick - last.tick >= TIME.ticksPerSecond) {
    const counts: OutputSample['counts'] = { home: company.finished };
    for (const site of company.sites) counts[site.region] = site.finished;
    samples.push({ tick: company.tick, counts });
    while (samples.length > 1 && (samples[0]?.tick ?? 0) < company.tick - MINUTE_TICKS) samples.shift();
  }
  return samples[0];
}

function observedRate(world: World, start: OutputSample | undefined, item: ItemType): number | null {
  if (!start || world.tick - start.tick < TIME.ticksPerSecond) return null;
  const before = start.counts[world.region ?? 'home']?.[item] ?? 0;
  const after = world.finished?.[item] ?? 0;
  return (after - before) * MINUTE_TICKS / (world.tick - start.tick);
}

type Issue = NonNullable<ReturnType<typeof diagnoseProduction>['issue']>;

export function ProductionPlanner({ open, world, sample, controls, onClose }: {
  open: boolean;
  world: World;
  sample: OutputSample | undefined;
  controls: WorkshopControls;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [recipeKey, setRecipeKey] = useState('');
  const [cadence, setCadence] = useState<ProductionCadence>(DEFAULT_CADENCE);
  const [target, setTarget] = useState('2');
  if (!open) return null;
  const options = productionOptions(world);
  const option = options.find(candidate => candidate.key === recipeKey) ?? options[0];
  const quantity = Number(target);
  const plan = option && Number.isFinite(quantity) && quantity >= 0.1 && quantity <= 10_000
    ? planProduction(option, cadence, quantity) : undefined;
  const actual = option ? observedRate(world, sample, option.recipe.output) : null;
  const diagnosis = option && diagnoseProduction(world, option.recipe.output);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const rate = (value: number) => t.planner.perMinute(number.format(value));
  const variantName = (candidate: ProductionOption) => candidate.purity ? t.town.purities[candidate.purity]
    : candidate.alternateRecipe ? t.planner.alternate : t.planner.standard;

  const renderIssue = ({ machine, reason, missing }: Issue) => (
    <div className="planner-issue">
      <p>
        <strong>{t.machines[machine.type].name} · {machine.x + 1}, {machine.y + 1}</strong>
        <span>{reason === 'low-power' ? t.planner.lowPower : t.production.status[reason]}</span>
        {missing.length > 0 && <small>{missing.map(({ item, count }) => `${count} × ${t.items[item]}`).join(' · ')}</small>}
      </p>
      <button type="button" className="button" onClick={() => {
        controls.inspectMachine(machine.id);
        onClose();
      }}>{t.planner.inspect(t.machines[machine.type].name)}</button>
    </div>
  );

  return (
    <Dialog wide title={t.planner.title} onDismiss={onClose}
      actions={<button type="button" className="button" onClick={onClose}>{t.tutorial.close}</button>}>
      {option ? <>
        <div className="planner-fields order-form">
          <label>
            <span>{t.planner.product}</span>
            <select aria-label={t.planner.product} value={option.key} onChange={event => setRecipeKey(event.target.value)}>
              {options.map(candidate => (
                <option key={candidate.key} value={candidate.key}>
                  {t.items[candidate.recipe.output]} · {variantName(candidate)} · {t.machines[candidate.type].name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.planner.target}</span>
            <input aria-label={t.planner.target} aria-invalid={!plan} type="number" min="0.1" max="10000" step="any"
              value={target} onChange={event => setTarget(event.target.value)} />
          </label>
          <label>
            <span>{t.planner.cadence}</span>
            <select aria-label={t.planner.cadence} value={cadence}
              onChange={event => setCadence(Number(event.target.value) as ProductionCadence)}>
              {PRODUCTION_CADENCES.map(value => <option key={value} value={value}>{value}&#8201;%</option>)}
            </select>
          </label>
        </div>
        <div className="planner-metrics">
          <dl className="machine-stats">
            {plan ? <>
              <div><dt>{t.planner.machineRate}</dt><dd>{rate(plan.each)}</dd></div>
              <div><dt>{t.planner.machinesNeeded}</dt><dd>{number.format(plan.machines)}</dd></div>
              <div><dt>{t.energy.demand}</dt><dd>{number.format(plan.demandKw)}&#8201;kW</dd></div>
            </> : <div><dt className="text-error">{t.planner.invalidTarget}</dt><dd>—</dd></div>}
            <div><dt>{t.planner.siteRate}</dt><dd>{actual === null ? '—' : rate(actual)}</dd></div>
          </dl>
          {plan && <section aria-labelledby="planner-inputs">
            <h3 id="planner-inputs" className="inspector-subtitle">{t.planner.inputs}</h3>
            {plan.inputs.length > 0 ? (
              <ul className="stock-list">
                {plan.inputs.map(({ item, rate: amount }) => (
                  <li key={item}><img src={ITEM_ART[item]} alt="" /><span>{t.items[item]}</span><strong>{rate(amount)}</strong></li>
                ))}
              </ul>
            ) : <p>{t.planner.noInputs}</p>}
          </section>}
        </div>
        <p className="order-hint">{t.planner.basis}</p>
        {diagnosis && <section className="planner-diagnosis" aria-labelledby="planner-diagnosis">
          <h3 id="planner-diagnosis" className="inspector-subtitle">{t.planner.diagnosis}</h3>
          <p>{t.planner.installed(diagnosis.installed)}</p>
          {diagnosis.issue
            ? renderIssue(diagnosis.issue)
            : diagnosis.installed > 0 && <p>{t.planner.noIssue}</p>}
          {diagnosis.upstream && <>
            <h4 className="inspector-subtitle">{t.planner.upstream}</h4>
            {renderIssue(diagnosis.upstream)}
          </>}
        </section>}
      </> : <p>{t.planner.noRecipes}</p>}
    </Dialog>
  );
}
