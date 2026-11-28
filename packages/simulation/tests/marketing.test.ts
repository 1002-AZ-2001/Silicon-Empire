import { CALENDAR, CAMPAIGNS, MARKETING, SUPPLIERS, TECHNOLOGIES, campaignCost, reputationPercent } from '@silicon-empire/game-data';
import type { TechId } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import {
  advanceCompetition, applyCommand, checkIntegrity, createCompetition, createWorld, leadTicksOf, marketDemand, marketPercent, purchaseLineCost,
  scarceItems, step,
} from '../src';
import type { CareerState, Command, CompetitionState, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

function careerOf(world: World): CareerState {
  const career = world.progress.career;
  if (!career) throw new Error('pas une carrière');
  return career;
}

/** Career with the given licences, borrowed capital `capitalCents` left in hand. */
function career(capitalCents = 2_000_000, extra: TechId[] = []): World {
  const world = createWorld('career');
  const technologies: TechId[] = ['passives', ...extra];
  const spent = technologies.slice(1).reduce((total, tech) => total + TECHNOLOGIES[tech].costCents, 0);
  const state = { ...careerOf(world), specialty: 'passives' as const, technologies, borrowedCents: capitalCents + spent };
  return { ...world, capitalCents, progress: { ...world.progress, career: state } };
}

function withCompetition(world: World, change: Partial<CompetitionState>): World {
  const state = careerOf(world);
  return { ...world, progress: { ...world.progress, career: { ...state, competition: { ...state.competition, ...change } } } };
}

describe('campagnes', () => {
  it('paie la campagne, en refuse une deuxième sur le même marché et relève la demande trois mois', () => {
    let world = career();
    const cost = campaignCost('capacitor-reel', 'national');
    world = run(world, { kind: 'launch-campaign', market: 'capacitor-reel', size: 'national' });
    expect(world.capitalCents).toBe(2_000_000 - cost);
    expect(careerOf(world).competition.marketingSpentCents).toBe(cost);
    expect(applyCommand(world, { kind: 'launch-campaign', market: 'capacitor-reel', size: 'local' })).toEqual({ ok: false, reason: 'campaign-running' });
    expect(applyCommand({ ...world, capitalCents: 0 }, { kind: 'launch-campaign', market: 'bare-pcb', size: 'local' }))
      .toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(applyCommand(createWorld('sandbox'), { kind: 'launch-campaign', market: 'bare-pcb', size: 'local' })).toEqual({ ok: false, reason: 'not-career' });
    const { competition } = careerOf(world);
    expect(marketDemand(competition, 'capacitor-reel', world.tick)).toBe(Math.round(300 * (100 + CAMPAIGNS.national.demandPercent) / 100));
    expect(marketDemand(competition, 'capacitor-reel', world.tick + MARKETING.campaignMonths * CALENDAR.monthTicks)).toBe(300);
    expect(checkIntegrity(world)).toBe(true);
  });

  it('fait monter l’indice de prix du marché promu', () => {
    const base = createCompetition(1975);
    const promoted = { ...base, campaigns: [{ market: 'office' as const, size: 'international' as const, endsTick: 3 * CALENDAR.monthTicks }] };
    const tick = CALENDAR.monthTicks;
    expect(advanceCompetition(promoted, 1975, tick).prices.office).toBeGreaterThan(advanceCompetition(base, 1975, tick).prices.office);
  });
});

describe('réputation', () => {
  it('module les prix de 85 % à 110 %', () => {
    expect([0, 25, 50, 75, 100].map(reputationPercent)).toEqual([85, 92, 100, 105, 110]);
    const world = withCompetition(career(), { reputation: 100 });
    expect(marketPercent(careerOf(world), 'capacitor-reel')).toBe(110);
  });

  it('gagne un point par mois de ventes et perd un point par rebut, cinq au plus', () => {
    const base = { ...createCompetition(1975), sold: { 'capacitor-reel': 10 } };
    expect(advanceCompetition(base, 1975, CALENDAR.monthTicks).reputation).toBe(51);
    expect(advanceCompetition(base, 1975, CALENDAR.monthTicks, 3).reputation).toBe(48);
    const worse = advanceCompetition(base, 1975, CALENDAR.monthTicks, 20);
    expect(worse.reputation).toBe(46);
    expect(worse.rejectsSeen).toBe(20);
  });

  it('pénalise une fois un contrat en retard', () => {
    let world = career(2_000_000, ['pcb', 'smt', 'computers']);
    world = run(world, { kind: 'build', type: 'shipping', x: 30, y: 30, rotation: 0 });
    world = run(world, { kind: 'start-sale', model: 'office' });
    const due = world.sales.active?.dueTick;
    expect(due).toBe(world.tick + MARKETING.contractTicks);
    const reputation = careerOf(world).competition.reputation;
    while (world.tick < (due ?? 0)) world = step(world);
    world = step(world);
    expect(world.sales.active?.late).toBe(true);
    expect(careerOf(world).competition.reputation).toBeLessThanOrEqual(reputation - MARKETING.reputation.late + MARKETING.reputation.activeMonth);
    expect(checkIntegrity(world)).toBe(true);
    const late = careerOf(world).competition.reputation;
    world = step(world);
    expect(careerOf(world).competition.reputation).toBe(late);
  });
});

describe('événements', () => {
  /** First month close, from a fresh competition, that starts an event of this kind. */
  function firstEvent(kind: 'shortage' | 'strike' | 'boom') {
    for (let month = 1; month < 600; month++) {
      const closed = advanceCompetition(createCompetition(1975, (month - 1) * CALENDAR.monthTicks), 1975, month * CALENDAR.monthTicks);
      const event = closed.events.find(candidate => candidate.kind === kind);
      if (event) return { closed, event };
    }
    throw new Error(`aucun événement ${kind}`);
  }

  it('tire les mêmes événements dans chaque partie', () => {
    const { event } = firstEvent('shortage');
    expect(firstEvent('shortage').event).toEqual(event);
    expect(event.endsTick - event.tick).toBe(MARKETING.events.shortage.months * CALENDAR.monthTicks);
  });

  it('renchérit une pièce en pénurie et rallonge les livraisons pendant une grève', () => {
    const { closed, event } = firstEvent('shortage');
    const item = event.item;
    if (!item) throw new Error('pénurie sans pièce');
    const world = { ...withCompetition(career(), closed), tick: event.tick };
    expect(scarceItems(world)).toEqual([item]);
    const line = { item, supplier: 'express' as const, lots: 1 };
    expect(purchaseLineCost(line, 100, scarceItems(world))).toBe(Math.floor(purchaseLineCost(line) * MARKETING.events.shortage.pricePercent / 100));
    const strike = firstEvent('strike');
    const striking = { ...withCompetition(career(), strike.closed), tick: strike.event.tick };
    expect(leadTicksOf(striking, 'economy')).toBe(SUPPLIERS.economy.leadTicks * MARKETING.events.strike.leadFactor);
    expect(leadTicksOf({ ...striking, tick: strike.event.endsTick }, 'economy')).toBe(SUPPLIERS.economy.leadTicks);
  });

  it('augmente la demande d’un marché pendant un boom', () => {
    const { closed, event } = firstEvent('boom');
    const market = event.market;
    if (!market) throw new Error('boom sans marché');
    expect(marketDemand(closed, market, event.tick)).toBeGreaterThan(marketDemand(closed, market, event.endsTick));
  });
});
