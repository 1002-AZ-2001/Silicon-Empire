import { CALENDAR } from './eras';
import { MARKET_PRICES } from './career';
import { MARKET_DEMAND } from './competition';
import { saleOffer } from './market';
import type { MarketId } from './competition';
import type { ItemType } from './items';

/**
 * Career marketing. A campaign raises the demand of one market for three months, which lifts its price
 * index. Reputation (0 to 100) follows contracts delivered on time or late and the rejects made; it moves
 * every career sale price. Events come from the same monthly draw as the price wars, so every game sees
 * the same ones.
 */
export const CAMPAIGN_SIZES = ['local', 'national', 'international'] as const;
export type CampaignSize = (typeof CAMPAIGN_SIZES)[number];

/** Extra demand while the campaign runs, and its price in percent of one month of the market at the reference price. */
export const CAMPAIGNS: Readonly<Record<CampaignSize, { readonly demandPercent: number; readonly costPercent: number }>> = {
  local: { demandPercent: 10, costPercent: 5 },
  national: { demandPercent: 20, costPercent: 12 },
  international: { demandPercent: 35, costPercent: 25 },
};

export const EVENT_KINDS = ['shortage', 'strike', 'boom'] as const;
export type MarketEventKind = (typeof EVENT_KINDS)[number];

export const MARKETING = {
  campaignMonths: 3,
  /** A career contract is due one month after it is signed. */
  contractTicks: CALENDAR.monthTicks,
  reputation: {
    start: 50,
    max: 100,
    /** Contract delivered in time, and contract past its due date. */
    onTime: 4,
    late: 6,
    /** A month with sales on the markets. */
    activeMonth: 1,
    /** One point per rejected unit made in the month, at most this many. */
    maxRejectLoss: 5,
    /** Price at reputation 100 and at reputation 0, in percent; 50 keeps the market price. */
    bestPercent: 110,
    worstPercent: 85,
  },
  events: {
    shortage: { chance: 6, months: 2, pricePercent: 150 },
    strike: { chance: 4, months: 1, leadFactor: 2 },
    boom: { chance: 6, months: 2, demandPercent: 30 },
  },
  /** Parts a shortage can hit. */
  shortageItems: [
    'ceramic-powder', 'copper-foil', 'fiberglass-sheet', 'ferrite-core', 'silicon-wafer', 'chip-substrate',
    'cpu-8c', 'gpu-8g', 'ram-16g', 'ssd-1t',
  ] as const satisfies readonly ItemType[],
  /** Events kept for the panel. */
  maxEvents: 6,
} as const;

/** Reference price of one unit on a market. */
export function marketReferenceCents(market: MarketId): number {
  if (market === 'office' || market === 'gaming' || market === 'professional') return saleOffer(market).unitPriceCents;
  return MARKET_PRICES[market] ?? 0;
}

/** Price of a campaign: a share of one month of the market at the reference price, rounded to the euro. */
export function campaignCost(market: MarketId, size: CampaignSize): number {
  return Math.round(MARKET_DEMAND[market] * marketReferenceCents(market) * CAMPAIGNS[size].costPercent / 10_000) * 100;
}

/** Sale price change from reputation, in percent: from `worstPercent` at 0 to `bestPercent` at 100. */
export function reputationPercent(reputation: number): number {
  const { bestPercent, worstPercent, max, start } = MARKETING.reputation;
  return reputation >= start
    ? 100 + Math.floor((reputation - start) * (bestPercent - 100) / (max - start))
    : 100 - Math.ceil((start - reputation) * (100 - worstPercent) / start);
}
