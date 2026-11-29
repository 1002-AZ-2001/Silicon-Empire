import { BALANCE, activeLaunch, launchReport } from '@silicon-empire/tycoon';
import { useTycoonText } from './text';
import type { TycoonState } from '@silicon-empire/tycoon';

/** The workshop: the sale in progress, the brand's models and every launch's result. */
export function Studio({ state, onNew, onRevise, onReport }: {
  state: TycoonState;
  onNew: () => void;
  onRevise: (modelId: number) => void;
  onReport: (launchId: number) => void;
}) {
  const { x, money } = useTycoonText();
  const running = activeLaunch(state);
  const sold = running ? running.sold.reduce((total, units) => total + units, 0) : 0;
  return (
    <section className="tycoon-studio" aria-labelledby="studio-title">
      <header className="tycoon-section-head">
        <h2 id="studio-title">{x.studio.title}</h2>
        <button type="button" className="button button-primary" onClick={onNew}>{x.studio.newPc}</button>
      </header>
      {state.launches.length === 0 && <p className="studio-welcome">{x.studio.welcome}</p>}
      {running && (
        <article className="sale-card" aria-label={x.studio.saleTitle}>
          <h3>{x.studio.saleTitle} · {running.name} <small>{x.studio.revision(running.revision)}</small></h3>
          <progress max={BALANCE.saleDays} value={running.sold.length} aria-label={x.studio.saleDay(running.sold.length, BALANCE.saleDays)} />
          <p>
            <span>{x.studio.saleDay(running.sold.length, BALANCE.saleDays)}</span>
            <span>{x.studio.sold(sold, running.batch)}</span>
            <span>{x.studio.revenue} {money(sold * running.priceCents)}</span>
          </p>
          <p className="sale-hint">{x.studio.waitSale}</p>
          <button type="button" className="button" onClick={() => onReport(running.id)}>{x.studio.report}</button>
        </article>
      )}
      {state.models.length > 0 && (
        <section aria-labelledby="studio-models">
          <h3 id="studio-models">{x.studio.models}</h3>
          <ul className="model-list">
            {state.models.map(model => {
              const last = state.launches.filter(launch => launch.modelId === model.id).at(-1);
              const report = last && launchReport(state, last.id);
              return (
                <li key={model.id} className="model-card">
                  <strong>{model.name}</strong>
                  <span>{x.design.audiences[model.audience].name} · {x.studio.revision(model.revision)}</span>
                  {report && (
                    <span className={report.over ? (report.resultCents >= 0 ? 'tone-good' : 'tone-bad') : undefined}>
                      {report.over ? `${x.studio.result} ${report.resultCents >= 0 ? '+' : ''}${money(report.resultCents)}` : x.studio.selling}
                    </span>
                  )}
                  <span className="model-actions">
                    {last && <button type="button" className="button" onClick={() => onReport(last.id)}>{x.studio.report}</button>}
                    <button type="button" className="button" onClick={() => onRevise(model.id)}>{x.studio.revise}</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section aria-labelledby="studio-launches">
        <h3 id="studio-launches">{x.studio.launches}</h3>
        {state.launches.length === 0 ? <p className="choice-hint">{x.studio.noLaunch}</p> : (
          <ol className="launch-list">
            {[...state.launches].reverse().map(launch => {
              const report = launchReport(state, launch.id);
              return (
                <li key={launch.id}>
                  <button type="button" className="launch-row" onClick={() => onReport(launch.id)}>
                    <span>{launch.name} · {x.studio.revision(launch.revision)}</span>
                    <span>{x.studio.sold(report?.unitsSold ?? 0, launch.batch)}</span>
                    <span className={report?.over ? (report.resultCents >= 0 ? 'tone-good' : 'tone-bad') : undefined}>
                      {report?.over ? `${report.resultCents >= 0 ? '+' : ''}${money(report.resultCents)}` : x.studio.selling}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </section>
  );
}
