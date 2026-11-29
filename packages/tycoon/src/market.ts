import { AUDIENCE_RULES, BALANCE } from './catalog';
import type { Audience } from './catalog';

/** How much a price helps or hurts demand: 1 at the audience's reference price. */
export function priceFactor(audience: Audience, priceCents: number): number {
  const rules = AUDIENCE_RULES[audience];
  return (rules.referencePriceCents / priceCents) ** rules.priceElasticity;
}

/** Buyers on the first day of sale, for a PC of a given appeal sold at a given price. */
export function launchDemand(audience: Audience, appeal: number, priceCents: number): number {
  return AUDIENCE_RULES[audience].buyersPerDay * Math.max(0, appeal) ** BALANCE.appealExponent * priceFactor(audience, priceCents);
}

/** Buyers expected from the launch to the end of day `day` (exclusive), interest fading each day. */
export function expectedBuyers(firstDay: number, days: number): number {
  const decay = BALANCE.dailyDecay;
  return firstDay * (1 - decay ** days) / (1 - decay);
}

/**
 * Units sold each day of the sale, never more than the series: whole units, from the expected buyers
 * rounded down as they accumulate, so the same launch always sells the same way.
 */
export function dailySales(firstDay: number, batch: number, days = BALANCE.saleDays): number[] {
  const sales: number[] = [];
  let sold = 0;
  for (let day = 0; day < days; day++) {
    const total = Math.min(batch, Math.floor(expectedBuyers(firstDay, day + 1) + 1e-9));
    sales.push(total - sold);
    sold = total;
  }
  return sales;
}
