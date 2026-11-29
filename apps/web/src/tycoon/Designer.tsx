import { AUDIENCES, AUDIENCE_RULES, BALANCE, PARTS, SLOTS, buildStats, checkLaunch, fitFor, investmentOf, partsFor } from '@silicon-empire/tycoon';
import { useId, useState } from 'react';
import { RATES } from '../i18n';
import { useTycoonText } from './text';
import type { Audience, Build, LaunchPlan, PartId, PcModel, Slot, TycoonState } from '@silicon-empire/tycoon';

const DEFAULT_BUILD: Build = { cpu: 'cpu-r8', gpu: 'gpu-integrated', cooling: 'cooler-stock' };

/** A bar from 0 to `max` with the value and the audience's mark on it. */
function Gauge({ value, max, mark, tone }: { value: number; max: number; mark: number; tone: 'good' | 'warn' | 'bad' }) {
  return (
    <span className="gauge" aria-hidden="true">
      <span className={`gauge-fill gauge-${tone}`} style={{ width: `${Math.min(100, value / max * 100)}%` }} />
      <span className="gauge-mark" style={{ left: `${Math.min(100, mark / max * 100)}%` }} />
    </span>
  );
}

/**
 * Design of a PC or of a model's next revision: audience, name and parts with their effects shown as
 * they change, then price and series size with the investment charged at launch.
 */
export function Designer({ state, model, onLaunch, onBack }: {
  state: TycoonState;
  /** The model to revise, if any: its sheet is the starting point. */
  model: PcModel | null;
  onLaunch: (plan: LaunchPlan) => void;
  onBack: () => void;
}) {
  const { x, money, number, currency } = useTycoonText();
  const last = model && state.launches.filter(launch => launch.modelId === model.id).at(-1);
  const [audience, setAudience] = useState<Audience>(model?.audience ?? 'office');
  const [name, setName] = useState(model?.name ?? '');
  const [build, setBuild] = useState<Build>(model?.build ?? DEFAULT_BUILD);
  // Prices are typed in the display currency; the game keeps euro cents.
  const toDisplay = (cents: number) => Math.round(cents * RATES[currency] / 100);
  const [price, setPrice] = useState(String(toDisplay(last?.priceCents ?? AUDIENCE_RULES[audience].referencePriceCents)));
  const [batch, setBatch] = useState(String(last?.batch ?? 50));
  const nameId = useId();
  const rules = AUDIENCE_RULES[audience];
  const stats = buildStats(build);
  const fit = fitFor(audience, stats);
  const priceCents = Math.round(Number(price) / RATES[currency] * 100);
  const plan: LaunchPlan = { ...(model ? { modelId: model.id } : {}), name, audience, build, priceCents, batch: Number(batch) };
  const error = checkLaunch(state, plan);
  const investment = Number.isInteger(plan.batch) && plan.batch > 0 ? investmentOf(plan) : 0;
  const choose = (slot: Slot, part: PartId) => setBuild({ ...build, [slot]: part });
  const noiseTone = fit.silence >= 0.75 ? 'good' : fit.silence >= 0.4 ? 'warn' : 'bad';
  const performanceTone = fit.performance >= 1 ? 'good' : fit.performance >= 0.75 ? 'warn' : 'bad';
  const errorText = error === 'invalid-price'
    ? x.design.errors['invalid-price'](money(BALANCE.minPriceCents), money(BALANCE.maxPriceCents))
    : error && x.design.errors[error];

  return (
    <section className="tycoon-designer" aria-labelledby="designer-title">
      <header className="tycoon-section-head">
        <h2 id="designer-title">{model ? x.design.reviseTitle(model.name, model.revision + 1) : x.design.newTitle}</h2>
        <button type="button" className="button" onClick={onBack}>{x.design.back}</button>
      </header>
      <div className="designer-grid">
        <div className="designer-choices">
          <fieldset className="choice-group">
            <legend>{x.design.audience}</legend>
            <div className="audience-options">
              {AUDIENCES.map(option => (
                <label key={option} className={`audience-card${audience === option ? ' is-chosen' : ''}`}>
                  <input type="radio" name="audience" value={option} checked={audience === option} onChange={() => {
                    setAudience(option);
                    if (!model) setPrice(String(toDisplay(AUDIENCE_RULES[option].referencePriceCents)));
                  }} />
                  <strong>{x.design.audiences[option].name}</strong>
                  <span>{x.design.audiences[option].description}</span>
                </label>
              ))}
            </div>
            <p className="choice-hint">{x.design.expectations(rules.performanceTarget, rules.comfortDb, money(rules.referencePriceCents))}</p>
          </fieldset>

          <div className="choice-group">
            <label htmlFor={nameId} className="choice-label">{x.design.name}</label>
            <input id={nameId} className="text-input" value={name} maxLength={BALANCE.maxNameLength} placeholder={x.design.namePlaceholder}
              onChange={event => setName(event.target.value)} />
          </div>

          {SLOTS.map(slot => (
            <fieldset key={slot} className="choice-group">
              <legend>{x.design.slots[slot]}</legend>
              <div className="part-options">
                {partsFor(slot).map(id => {
                  const part = PARTS[id];
                  return (
                    <label key={id} className={`part-card${build[slot] === id ? ' is-chosen' : ''}`}>
                      <input type="radio" name={slot} value={id} checked={build[slot] === id} onChange={() => choose(slot, id)} />
                      <strong>{x.design.parts[id]}</strong>
                      <span className="part-cost">{money(part.costCents)}</span>
                      <span className="part-traits">
                        {'capacityW' in part
                          ? x.design.coolerTraits(part.capacityW, part.baseNoiseDb)
                          : x.design.partTraits(part.performance, part.heatW)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        <aside className="pc-sheet" aria-label={x.design.sheet}>
          <h3>{name.trim() || x.design.namePlaceholder}</h3>
          <dl className="sheet-stats">
            <div><dt>{x.design.unitCost}</dt><dd>{money(stats.unitCostCents)}</dd></div>
            <div>
              <dt>{x.design.performance}</dt>
              <dd>{stats.performance} <small>{x.design.target(rules.performanceTarget)}</small></dd>
              <Gauge value={stats.performance} max={110} mark={rules.performanceTarget} tone={performanceTone} />
            </div>
            <div>
              <dt>{x.design.noise}</dt>
              <dd className={`tone-${noiseTone}`}>{number(stats.noiseDb, 1)} dB <small>{x.design.comfort(rules.comfortDb)}</small></dd>
              <Gauge value={stats.noiseDb} max={70} mark={rules.comfortDb} tone={noiseTone} />
            </div>
            <div><dt>{x.design.heat}</dt><dd>{stats.heatW} W <small>{x.design.load(Math.round(stats.load * 100))}</small></dd></div>
            <div>
              <dt>{x.design.appeal}</dt>
              <dd>{Math.round(fit.appeal * 100)} %</dd>
              <Gauge value={fit.appeal * 100} max={120} mark={100} tone={fit.appeal >= 0.85 ? 'good' : fit.appeal >= 0.6 ? 'warn' : 'bad'} />
            </div>
          </dl>
          <p className="sheet-hint">{x.design.appealHint}</p>

          <h3>{x.design.commercial}</h3>
          <div className="commercial-form">
            <label>
              <span>{x.design.price} ({currency})</span>
              <input type="number" className="text-input" min={0} step={currency === 'JPY' ? 100 : 1} value={price} onChange={event => setPrice(event.target.value)} />
            </label>
            <label>
              <span>{x.design.batch} ({x.design.batchUnit})</span>
              <input type="number" className="text-input" min={BALANCE.minBatch} max={BALANCE.maxBatch} step={10} value={batch}
                onChange={event => setBatch(event.target.value)} />
            </label>
          </div>
          <dl className="sheet-stats">
            <div><dt>{x.design.margin}</dt><dd className={priceCents > stats.unitCostCents ? undefined : 'tone-bad'}>{money(priceCents - stats.unitCostCents)}</dd></div>
            <div>
              <dt>{x.design.investment}</dt>
              <dd>{money(investment)}</dd>
              <small className="sheet-detail">{x.design.investmentDetail(money(investment - BALANCE.launchCostCents), money(BALANCE.launchCostCents))}</small>
            </div>
            <div><dt>{x.design.cashAfter}</dt><dd className={state.cashCents - investment < 0 ? 'tone-bad' : undefined}>{money(state.cashCents - investment)}</dd></div>
          </dl>
          {errorText && name.trim() !== '' && <p className="tone-bad" role="status">{errorText}</p>}
          <button type="button" className="button button-primary launch-button" disabled={error !== null} onClick={() => onLaunch(plan)}>
            {x.design.launch}
          </button>
        </aside>
      </div>
    </section>
  );
}
