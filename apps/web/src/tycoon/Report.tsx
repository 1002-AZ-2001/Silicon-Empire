import { AUDIENCE_RULES, BALANCE, buildStats, launchReport } from '@silicon-empire/tycoon';
import { useTycoonText } from './text';
import type { Factor, LaunchReport, TycoonState } from '@silicon-empire/tycoon';

/** The first bad factor gives the idea for the next revision. */
function nextIdea(report: LaunchReport): keyof ReturnType<typeof useTycoonText>['x']['report']['next'] {
  const bad = report.factors.find(factor => factor.tone === 'bad' && (factor.units !== 0 || factor.kind === 'margin'));
  if (!bad) return 'none';
  if (bad.kind === 'series') return bad.units > 0 ? 'soldOut' : 'unsold';
  return bad.kind;
}

/** Sales, result and the reasons behind them, compared with the model's previous revision. */
export function Report({ state, launchId, onRevise, onNew, onBack }: {
  state: TycoonState;
  launchId: number;
  onRevise: (modelId: number) => void;
  onNew: () => void;
  onBack: () => void;
}) {
  const { x, money, number } = useTycoonText();
  const report = launchReport(state, launchId);
  if (!report) return null;
  const { launch, stats } = report;
  const rules = AUDIENCE_RULES[launch.audience];
  const noise = `${number(stats.noiseDb, 1)} dB`;
  const factorText = (factor: Factor) => {
    const units = Math.abs(factor.units);
    if (factor.kind === 'series') return factor.units > 0 ? x.report.factors.soldOut(units, report.soldOutDay ?? 0) : x.report.factors.unsold(units);
    if (factor.kind === 'margin') return x.report.factors.margin;
    const value = factor.kind === 'noise' ? noise : money(rules.referencePriceCents);
    return x.report.factors[factor.kind][factor.tone](units, value);
  };
  const previous = report.previous && launchReport(state, report.previous.id);
  const latest = state.launches.filter(other => other.modelId === launch.modelId).at(-1);

  return (
    <section className="tycoon-report" aria-labelledby="report-title">
      <header className="tycoon-section-head">
        <h2 id="report-title">{x.report.title(launch.name, launch.revision)}</h2>
        <button type="button" className="button" onClick={onBack}>{x.report.back}</button>
      </header>
      {!report.over && <p className="report-running" role="status">{x.report.running(launch.sold.length, BALANCE.saleDays)}</p>}
      <dl className="report-figures" aria-label={x.report.result}>
        <div><dt>{x.report.sold}</dt><dd>{report.unitsSold} / {launch.batch}</dd></div>
        <div><dt>{x.report.unsold}</dt><dd>{report.over ? report.unsold : '—'}</dd></div>
        <div><dt>{x.report.revenue}</dt><dd>{money(report.revenueCents)}</dd></div>
        <div><dt>{x.report.clearance}</dt><dd>{money(report.clearanceCents)}</dd></div>
        <div><dt>{x.report.investment}</dt><dd>−{money(launch.investmentCents)}</dd></div>
        <div className="report-result">
          <dt>{x.report.result}</dt>
          <dd className={report.resultCents >= 0 ? 'tone-good' : 'tone-bad'}>{report.resultCents >= 0 ? '+' : ''}{money(report.resultCents)}</dd>
        </div>
      </dl>
      {report.soldOutDay !== null && <p className="report-note">{x.report.soldOut(report.soldOutDay)}</p>}

      <div className="report-columns">
        <section aria-labelledby="report-why">
          <h3 id="report-why">{x.report.why}</h3>
          <ul className="factor-list">
            {report.factors.map(factor => (
              <li key={factor.kind} className={`factor factor-${factor.tone}`}>{factorText(factor)}</li>
            ))}
          </ul>
          <h3>{x.report.nextTitle}</h3>
          <p className="next-idea">{x.report.next[nextIdea(report)]}</p>
        </section>
        <section aria-labelledby="report-reviews">
          <h3 id="report-reviews">{x.report.reviewsTitle}</h3>
          <ul className="review-list">
            {report.reviews.map(review => <li key={review}>{x.report.reviews[review]}</li>)}
          </ul>
          {previous && (
            <>
              <h3>{x.report.compareTitle(previous.launch.revision)}</h3>
              <table className="compare-table">
                <thead>
                  <tr><th scope="col" /><th scope="col">{x.studio.revision(previous.launch.revision)}</th><th scope="col">{x.studio.revision(launch.revision)}</th></tr>
                </thead>
                <tbody>
                  <tr><th scope="row">{x.report.compare.noise}</th><td>{number(buildStats(previous.launch.build).noiseDb, 1)} dB</td><td>{noise}</td></tr>
                  <tr><th scope="row">{x.report.compare.unitCost}</th><td>{money(previous.launch.unitCostCents)}</td><td>{money(launch.unitCostCents)}</td></tr>
                  <tr><th scope="row">{x.report.compare.sold}</th><td>{previous.unitsSold}</td><td>{report.unitsSold}</td></tr>
                  <tr><th scope="row">{x.report.compare.result}</th><td>{money(previous.resultCents)}</td><td>{money(report.resultCents)}</td></tr>
                </tbody>
              </table>
            </>
          )}
        </section>
      </div>
      <div className="report-actions">
        {report.over && latest?.id === launch.id && (
          <button type="button" className="button button-primary" onClick={() => onRevise(launch.modelId)}>{x.report.revise}</button>
        )}
        {report.over && <button type="button" className="button" onClick={onNew}>{x.report.newPc}</button>}
      </div>
    </section>
  );
}
