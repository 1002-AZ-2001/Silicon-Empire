import { CAREER, MARKET_IDS, WORKSHOP } from '@silicon-empire/game-data';
import { rivalSupply } from './competition';
import { powerOf } from './power';
import { rewardsEarned } from './progress';
import { salesAccounts } from './sales';
import type { CareerState } from './career';
import type { World } from './world';

/** Money the company earned since its start (sales, rewards, abroad), and what it spent net of refunds. Loans are neither. */
export function companyAccounts(world: World): { readonly earnedCents: number; readonly spentCents: number } {
  const career = world.progress.career;
  const start = career ? CAREER.initialCapitalCents : WORKSHOP.initialCapitalCents;
  const borrowed = career?.borrowedCents ?? 0;
  const earned = rewardsEarned(world.progress) + (world.progress.rewardBonusCents ?? 0) + salesAccounts(world.sales).revenueCents +
    (career ? career.marketRevenueCents + career.abroad.revenueCents : 0);
  return { earnedCents: earned, spentCents: start + borrowed + earned - world.capitalCents };
}

/** Units every machine of the company has made since the start. */
export function unitsMade(world: World): number {
  return Object.values(world.ledger.produced).reduce((total, units) => total + (units ?? 0), 0);
}

/** Power drawn and available on the shown layout, in kW, summed over its networks. */
export function powerTotals(world: World): { readonly demandKw: number; readonly supplyKw: number } {
  return powerOf(world).networks.reduce(
    (total, network) => ({ demandKw: total.demandKw + network.demandKw, supplyKw: total.supplyKw + network.supplyKw }),
    { demandKw: 0, supplyKw: 0 },
  );
}

/** Share of all units sold last month on the career markets that came from the company, in percent. */
export function overallShare(career: CareerState): number {
  const { competition } = career;
  let own = 0;
  let total = 0;
  for (const market of MARKET_IDS) {
    const sold = competition.lastSold[market] ?? 0;
    own += sold;
    total += sold + rivalSupply(competition, market);
  }
  return total === 0 ? 0 : Math.round(own * 100 / total);
}
