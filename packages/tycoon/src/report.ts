import { AUDIENCE_RULES, BALANCE } from './catalog';
import { buildStats, fitFor } from './design';
import { dailySales, launchDemand } from './market';
import { firstDayDemand } from './game';
import type { BuildStats, Fit } from './design';
import type { Launch, TycoonState } from './game';

export type FactorKind = 'performance' | 'noise' | 'price' | 'series' | 'margin';
export type Tone = 'good' | 'bad' | 'neutral';

/**
 * One reason for the result. `units` is how many more units the launch would have sold (or fewer, if
 * negative) had this point been ideal for the audience, within the same series.
 */
export interface Factor {
  readonly kind: FactorKind;
  readonly tone: Tone;
  readonly units: number;
}

/** What the press and buyers say, as keys the interface words. */
export type Review =
  | 'performance-great' | 'performance-fine' | 'performance-weak'
  | 'noise-quiet' | 'noise-fine' | 'noise-loud'
  | 'price-cheap' | 'price-fair' | 'price-high';

export interface LaunchReport {
  readonly launch: Launch;
  readonly stats: BuildStats;
  readonly fit: Fit;
  readonly unitsSold: number;
  readonly unsold: number;
  readonly revenueCents: number;
  readonly clearanceCents: number;
  /** Revenue and clearance minus the investment; final once the sale is over. */
  readonly resultCents: number;
  /** Day of the sale (1-based) on which the series ran out, if it did. */
  readonly soldOutDay: number | null;
  readonly over: boolean;
  readonly factors: readonly Factor[];
  readonly reviews: readonly Review[];
  /** The model's previous launch, to compare the revisions. */
  readonly previous: Launch | null;
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Units the launch would sell over the whole sale with another appeal or price. */
function unitsWith(launch: Launch, appeal: number, priceCents: number): number {
  return sum(dailySales(launchDemand(launch.audience, appeal, priceCents), launch.batch));
}

export function launchReport(state: TycoonState, launchId: number): LaunchReport | null {
  const launch = state.launches.find(candidate => candidate.id === launchId);
  if (!launch) return null;
  const rules = AUDIENCE_RULES[launch.audience];
  const stats = buildStats(launch.build);
  const fit = fitFor(launch.audience, stats);
  const over = launch.clearanceCents !== null;
  const unitsSold = sum(launch.sold);
  const unsold = launch.batch - unitsSold;
  const revenueCents = unitsSold * launch.priceCents;
  const clearanceCents = launch.clearanceCents ?? 0;
  let running = 0;
  const soldOutIndex = launch.sold.findIndex(units => (running += units) >= launch.batch);
  // The planned sale, to weigh each factor against the same full period.
  const planned = sum(dailySales(firstDayDemand(launch), launch.batch));
  const effect = (appeal: number, price = launch.priceCents) => unitsWith(launch, appeal, price) - planned;
  const ideal = { performance: Math.max(1, fit.performance), silence: 1 };
  const appealWith = (performance: number, silence: number) => rules.performanceWeight * performance + rules.silenceWeight * silence;

  const priceRatio = launch.priceCents / rules.referencePriceCents;
  const factors: Factor[] = [
    { kind: 'performance', tone: fit.performance >= 1 ? 'good' : fit.performance < 0.75 ? 'bad' : 'neutral', units: effect(appealWith(ideal.performance, fit.silence)) },
    { kind: 'noise', tone: fit.silence >= 0.75 ? 'good' : fit.silence < 0.4 ? 'bad' : 'neutral', units: effect(appealWith(fit.performance, 1)) },
    { kind: 'price', tone: priceRatio <= 0.92 ? 'good' : priceRatio >= 1.12 ? 'bad' : 'neutral', units: effect(fit.appeal, rules.referencePriceCents) },
  ];
  if (over || soldOutIndex >= 0) {
    // A series that ran out early lost buyers; one left with a large stock cost its unsold units.
    const demand = Math.floor(sum(dailySales(firstDayDemand(launch), Number.MAX_SAFE_INTEGER)));
    if (soldOutIndex >= 0 && soldOutIndex < BALANCE.saleDays - 1) factors.push({ kind: 'series', tone: 'bad', units: demand - launch.batch });
    else if (over && unsold > launch.batch * 0.2) factors.push({ kind: 'series', tone: 'bad', units: -unsold });
  }
  if (launch.priceCents <= launch.unitCostCents) factors.push({ kind: 'margin', tone: 'bad', units: 0 });

  const reviews: Review[] = [
    fit.performance >= 1 ? 'performance-great' : fit.performance >= 0.75 ? 'performance-fine' : 'performance-weak',
    fit.silence >= 0.75 ? 'noise-quiet' : fit.silence >= 0.4 ? 'noise-fine' : 'noise-loud',
    priceRatio <= 0.92 ? 'price-cheap' : priceRatio < 1.12 ? 'price-fair' : 'price-high',
  ];
  const previous = state.launches.filter(other => other.modelId === launch.modelId && other.revision < launch.revision).at(-1) ?? null;
  return {
    launch, stats, fit, unitsSold, unsold, revenueCents, clearanceCents,
    resultCents: revenueCents + clearanceCents - launch.investmentCents,
    soldOutDay: soldOutIndex >= 0 ? soldOutIndex + 1 : null,
    over,
    // The largest effects first: they explain the result best.
    factors: factors.sort((a, b) => Math.abs(b.units) - Math.abs(a.units)),
    reviews,
    previous,
  };
}
