import { CALENDAR, TIME, reputationPercent } from '@silicon-empire/game-data';
import { companyAccounts, overallShare, powerTotals, unitsMade } from '@silicon-empire/simulation';
import { useRef } from 'react';
import { useI18n } from '../i18n';
import type { World } from '@silicon-empire/simulation';

interface Sample {
  readonly tick: number;
  readonly earnedCents: number;
  readonly spentCents: number;
  readonly made: number;
}

/** A sample every simulated second keeps one month of history in memory; it starts again when a game is opened. */
const SAMPLE_TICKS = TIME.ticksPerSecond;
const MINUTE_TICKS = 60 * TIME.ticksPerSecond;

function since(samples: readonly Sample[], tick: number): Sample | undefined {
  return samples.find(sample => sample.tick >= tick);
}

/**
 * Live statistics under the header: money earned and spent over the last month of play, units made per
 * simulated minute, power drawn and available, and in a career the reputation and market share.
 * `company` holds the accounts; `view` is the layout shown, for its power.
 */
export function StatsBar({ company, view }: { company: World; view: World }) {
  const { t, money } = useI18n();
  const samples = useRef<Sample[]>([]);
  const accounts = companyAccounts(company);
  const current: Sample = { tick: company.tick, ...accounts, made: unitsMade(company) };
  const history = samples.current;
  const last = history[history.length - 1];
  // A reloaded or replaced game starts its history again.
  if (last && current.tick < last.tick) history.length = 0;
  if (!last || current.tick - last.tick >= SAMPLE_TICKS) {
    history.push(current);
    while (history.length > 1 && (history[0]?.tick ?? 0) < current.tick - CALENDAR.monthTicks) history.shift();
  }
  const first = history[0] ?? current;
  const earned = current.earnedCents - first.earnedCents;
  const spent = current.spentCents - first.spentCents;
  const days = Math.round((current.tick - first.tick) * 30 / CALENDAR.monthTicks);
  const minute = since(history, current.tick - MINUTE_TICKS) ?? current;
  const elapsed = current.tick - minute.tick;
  const perMinute = elapsed > 0 ? Math.round((current.made - minute.made) * MINUTE_TICKS / elapsed) : 0;
  const power = company.utilities.enabled ? powerTotals(view) : null;
  const career = company.progress.career;

  return (
    <section className="workshop-stats" aria-label={t.stats.title}>
      <div className="stat" title={t.stats.periodHint}>
        <span className="metric-label">{t.stats.period(days)}</span>
        <strong aria-label={t.stats.earned}>+{money(earned)}</strong>
        <strong className="stat-spent" aria-label={t.stats.spent}>−{money(spent)}</strong>
        <strong className={earned - spent >= 0 ? 'stat-good' : 'stat-bad'} aria-label={t.stats.profit}>{money(earned - spent)}</strong>
      </div>
      <div className="stat">
        <span className="metric-label">{t.stats.production}</span>
        <strong aria-label={t.stats.production}>{t.stats.perMinute(perMinute)}</strong>
      </div>
      {power && (
        <div className="stat">
          <span className="metric-label">{t.stats.power}</span>
          <strong className={power.demandKw > power.supplyKw ? 'stat-bad' : undefined} aria-label={t.stats.power}>
            {power.demandKw} / {power.supplyKw}&#8201;kW
          </strong>
        </div>
      )}
      {career && (
        <div className="stat">
          <span className="metric-label">{t.marketing.reputation}</span>
          <strong aria-label={t.marketing.reputation}>
            {career.competition.reputation} · {reputationPercent(career.competition.reputation)}&#8201;%
          </strong>
        </div>
      )}
      {career && (
        <div className="stat">
          <span className="metric-label">{t.stats.share}</span>
          <strong aria-label={t.stats.share}>{overallShare(career)}&#8201;%</strong>
        </div>
      )}
    </section>
  );
}
