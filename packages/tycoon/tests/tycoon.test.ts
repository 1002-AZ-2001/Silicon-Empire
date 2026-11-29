import { describe, expect, it } from 'vitest';
import {
  BALANCE, BASE_COST_CENTS, activeLaunch, advanceDay, buildStats, checkLaunch, createTycoon, dailySales, fitFor, investmentOf, launch, launchReport,
} from '../src';
import type { LaunchPlan, TycoonState } from '../src';

const loudGamer: LaunchPlan = {
  name: 'Nova G1', audience: 'gaming', build: { cpu: 'cpu-r8', gpu: 'gpu-g16', cooling: 'cooler-stock' }, priceCents: 149_900, batch: 100,
};

function play(state: TycoonState): TycoonState {
  let current = state;
  while (activeLaunch(current)) current = advanceDay(current);
  return current;
}

function launched(state: TycoonState, plan: LaunchPlan): TycoonState {
  const result = launch(state, plan);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

describe('conception d’un PC', () => {
  it('additionne les coûts et les performances, et fait monter le bruit avec la chaleur', () => {
    const stats = buildStats(loudGamer.build);
    expect(stats.unitCostCents).toBe(BASE_COST_CENTS + 18_000 + 52_000 + 1_500);
    expect(stats.performance).toBe(90);
    expect(stats.heatW).toBe(285);
    const quiet = buildStats({ ...loudGamer.build, cooling: 'cooler-tower' });
    expect(quiet.noiseDb).toBeLessThan(stats.noiseDb - 15);
    expect(quiet.unitCostCents - stats.unitCostCents).toBe(4_000);
    // A dedicated card makes a better gaming PC but a hotter, dearer one.
    const integrated = buildStats({ ...loudGamer.build, gpu: 'gpu-integrated' });
    expect(integrated.performance).toBeLessThan(stats.performance);
    expect(integrated.noiseDb).toBeLessThan(stats.noiseDb);
    expect(integrated.unitCostCents).toBeLessThan(stats.unitCostCents);
  });

  it('juge différemment selon le public : le gaming veut des performances, la bureautique du silence', () => {
    const office = { cpu: 'cpu-a4', gpu: 'gpu-integrated', cooling: 'cooler-stock' } as const;
    expect(fitFor('office', buildStats(office)).appeal).toBeGreaterThan(fitFor('gaming', buildStats(office)).appeal);
    expect(fitFor('gaming', buildStats(loudGamer.build)).performance).toBeGreaterThan(1);
    expect(fitFor('gaming', buildStats(loudGamer.build)).silence).toBe(0);
  });

  it('vend des unités entières chaque jour, jamais plus que la série, toujours de la même façon', () => {
    const sales = dailySales(5.3, 100);
    expect(sales).toHaveLength(BALANCE.saleDays);
    expect(sales.every(units => Number.isInteger(units) && units >= 0)).toBe(true);
    expect(sales.reduce((a, b) => a + b, 0)).toBe(100);
    expect(dailySales(5.3, 100)).toEqual(sales);
    expect(dailySales(2, 1_000).reduce((a, b) => a + b, 0)).toBeLessThan(1_000);
  });
});

describe('lancements et rapports', () => {
  it('débite l’investissement une seule fois, encaisse chaque jour et solde les invendus à la fin', () => {
    const start = createTycoon();
    const state = launched(start, loudGamer);
    expect(state.cashCents).toBe(start.cashCents - investmentOf(loudGamer));
    expect(checkLaunch(state, loudGamer)).toBe('sale-running');
    const day1 = advanceDay(state);
    const first = activeLaunch(day1);
    expect(first?.sold).toHaveLength(1);
    expect(day1.cashCents).toBe(state.cashCents + (first?.sold[0] ?? 0) * loudGamer.priceCents);
    const done = play(state);
    const report = launchReport(done, done.launches[0]!.id)!;
    expect(report.over).toBe(true);
    expect(report.unitsSold + report.unsold).toBe(100);
    expect(done.cashCents).toBe(state.cashCents + report.revenueCents + report.clearanceCents);
    expect(report.resultCents).toBe(report.revenueCents + report.clearanceCents - investmentOf(loudGamer));
    expect(done.day).toBe(BALANCE.saleDays);
  });

  it('refuse un lancement sans budget, un prix ou une série hors bornes', () => {
    const state = createTycoon();
    expect(checkLaunch(state, { ...loudGamer, batch: 2_000 })).toBe('insufficient-funds');
    expect(checkLaunch(state, { ...loudGamer, priceCents: 50 })).toBe('invalid-price');
    expect(checkLaunch(state, { ...loudGamer, batch: 3 })).toBe('invalid-batch');
    expect(checkLaunch(state, { ...loudGamer, name: '  ' })).toBe('invalid-name');
  });

  it('scénario : un PC gaming critiqué pour son bruit, révisé avec un meilleur refroidissement au même prix, se vend mieux', () => {
    const first = play(launched(createTycoon(), loudGamer));
    const v1 = launchReport(first, first.launches[0]!.id)!;
    expect(v1.reviews).toContain('performance-great');
    expect(v1.reviews).toContain('noise-loud');
    // The report names the noise as the main reason, with the units it cost.
    expect(v1.factors[0]?.kind).toBe('noise');
    expect(v1.factors[0]?.tone).toBe('bad');
    expect(v1.factors[0]?.units).toBeGreaterThan(20);

    const modelId = first.models[0]!.id;
    const second = play(launched(first, { ...loudGamer, modelId, build: { ...loudGamer.build, cooling: 'cooler-tower' } }));
    expect(second.models).toHaveLength(1);
    expect(second.models[0]?.revision).toBe(2);
    const v2 = launchReport(second, second.launches[1]!.id)!;
    expect(v2.previous?.id).toBe(v1.launch.id);
    expect(v2.reviews).not.toContain('noise-loud');
    expect(v2.stats.noiseDb).toBeLessThan(v1.stats.noiseDb);
    expect(v2.launch.unitCostCents).toBeGreaterThan(v1.launch.unitCostCents);
    expect(v2.unitsSold).toBeGreaterThan(v1.unitsSold);
    expect(v2.resultCents).toBeGreaterThan(v1.resultCents);
  });
});
