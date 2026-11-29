import { AUDIENCES, BALANCE } from './catalog';
import { buildStats, fitFor, validBuild } from './design';
import { dailySales, launchDemand } from './market';
import type { Audience } from './catalog';
import type { Build } from './design';

/** A PC model of the brand; each launch is a revision of it. */
export interface PcModel {
  readonly id: number;
  readonly name: string;
  readonly audience: Audience;
  readonly build: Build;
  /** Revisions launched so far: 1 after the first launch. */
  readonly revision: number;
}

/** A series of a model put on sale: what was decided, and the units sold each day so far. */
export interface Launch {
  readonly id: number;
  readonly modelId: number;
  readonly revision: number;
  readonly name: string;
  readonly audience: Audience;
  readonly build: Build;
  readonly priceCents: number;
  readonly batch: number;
  readonly unitCostCents: number;
  /** Series and launch costs, paid once at the launch. */
  readonly investmentCents: number;
  readonly startDay: number;
  /** Units sold on each day already played; the sale ends after `BALANCE.saleDays` days. */
  readonly sold: readonly number[];
  /** Paid by the reseller for the unsold units, once the sale is over. */
  readonly clearanceCents: number | null;
}

export interface TycoonState {
  readonly cashCents: number;
  /** Days played since the start. */
  readonly day: number;
  readonly models: readonly PcModel[];
  readonly launches: readonly Launch[];
  readonly nextId: number;
}

export function createTycoon(): TycoonState {
  return { cashCents: BALANCE.startCashCents, day: 0, models: [], launches: [], nextId: 1 };
}

/** What the player sets before a launch. A `modelId` launches a revision of that model. */
export interface LaunchPlan {
  readonly modelId?: number;
  readonly name: string;
  readonly audience: Audience;
  readonly build: Build;
  readonly priceCents: number;
  readonly batch: number;
}

export type LaunchError = 'sale-running' | 'invalid-name' | 'invalid-build' | 'invalid-price' | 'invalid-batch' | 'no-model' | 'insufficient-funds';

export function investmentOf(plan: Pick<LaunchPlan, 'build' | 'batch'>): number {
  return buildStats(plan.build).unitCostCents * plan.batch + BALANCE.launchCostCents;
}

export function activeLaunch(state: TycoonState): Launch | undefined {
  return state.launches.find(launch => launch.clearanceCents === null);
}

export function checkLaunch(state: TycoonState, plan: LaunchPlan): LaunchError | null {
  if (activeLaunch(state)) return 'sale-running';
  const name = plan.name.trim();
  if (name.length === 0 || name.length > BALANCE.maxNameLength) return 'invalid-name';
  if (!AUDIENCES.includes(plan.audience) || !validBuild(plan.build)) return 'invalid-build';
  if (!Number.isInteger(plan.priceCents) || plan.priceCents < BALANCE.minPriceCents || plan.priceCents > BALANCE.maxPriceCents) return 'invalid-price';
  if (!Number.isInteger(plan.batch) || plan.batch < BALANCE.minBatch || plan.batch > BALANCE.maxBatch) return 'invalid-batch';
  if (plan.modelId !== undefined && !state.models.some(model => model.id === plan.modelId)) return 'no-model';
  if (investmentOf(plan) > state.cashCents) return 'insufficient-funds';
  return null;
}

/** Pays the series and the launch once, records the model's new revision and opens the sale. */
export function launch(state: TycoonState, plan: LaunchPlan): { ok: true; state: TycoonState; launch: Launch } | { ok: false; reason: LaunchError } {
  const error = checkLaunch(state, plan);
  if (error) return { ok: false, reason: error };
  const name = plan.name.trim();
  const previous = state.models.find(model => model.id === plan.modelId);
  const model: PcModel = previous
    ? { ...previous, name, audience: plan.audience, build: plan.build, revision: previous.revision + 1 }
    : { id: state.nextId, name, audience: plan.audience, build: plan.build, revision: 1 };
  const investmentCents = investmentOf(plan);
  const record: Launch = {
    id: state.nextId + (previous ? 0 : 1), modelId: model.id, revision: model.revision, name, audience: plan.audience, build: plan.build,
    priceCents: plan.priceCents, batch: plan.batch, unitCostCents: buildStats(plan.build).unitCostCents, investmentCents,
    startDay: state.day, sold: [], clearanceCents: null,
  };
  return {
    ok: true,
    launch: record,
    state: {
      ...state,
      cashCents: state.cashCents - investmentCents,
      models: previous ? state.models.map(other => (other.id === model.id ? model : other)) : [...state.models, model],
      launches: [...state.launches, record],
      nextId: record.id + 1,
    },
  };
}

/** Buyers on the first day of a launch's sale, from its audience, its build and its price. */
export function firstDayDemand(launch: Pick<Launch, 'audience' | 'build' | 'priceCents'>): number {
  return launchDemand(launch.audience, fitFor(launch.audience, buildStats(launch.build)).appeal, launch.priceCents);
}

/**
 * Plays one day: the running sale sells that day's units and cashes them in at once. On its last day,
 * the unsold units go to the reseller. Without a sale, time does not pass.
 */
export function advanceDay(state: TycoonState): TycoonState {
  const running = activeLaunch(state);
  if (!running) return state;
  const plan = dailySales(firstDayDemand(running), running.batch);
  const day = running.sold.length;
  const units = plan[day] ?? 0;
  const sold = [...running.sold, units];
  const over = sold.length >= plan.length;
  const unsold = running.batch - sold.reduce((total, count) => total + count, 0);
  // The reseller pays whole euros per unit.
  const clearanceCents = over ? unsold * Math.round(running.unitCostCents * BALANCE.clearancePercent / 10_000) * 100 : null;
  const updated: Launch = { ...running, sold, clearanceCents };
  return {
    ...state,
    day: state.day + 1,
    cashCents: state.cashCents + units * running.priceCents + (clearanceCents ?? 0),
    launches: state.launches.map(other => (other.id === running.id ? updated : other)),
  };
}
