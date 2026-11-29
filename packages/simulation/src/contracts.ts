import { CONTRACTS, CONTRACT_ITEMS, ITEM_TYPES, MISSIONS, maxContractReward } from '@silicon-empire/game-data';
import type { ItemType, Mission } from '@silicon-empire/game-data';
import { addItems } from './inventory';
import type { Inventory } from './inventory';
import { producersOf } from './planner';
import { orderableItems } from './progress';
import type { Progress } from './progress';
import type { World } from './world';

/** An order on the board, until it is accepted or the board is renewed. */
export interface ContractOffer {
  readonly id: number;
  readonly item: ItemType;
  readonly units: number;
  readonly rewardCents: number;
  /** Months from acceptance to the due date. */
  readonly months: number;
}

/** An accepted order, filled by the shipping docks assigned to it. */
export interface Contract {
  readonly id: number;
  readonly item: ItemType;
  readonly units: number;
  readonly delivered: number;
  readonly rewardCents: number;
  readonly dueTick: number;
}

export interface ContractState {
  readonly offers: readonly ContractOffer[];
  readonly active: readonly Contract[];
  readonly nextId: number;
  /** Tick of the next board renewal. */
  readonly refreshTick: number;
  /** Index of the current mission in the chain, and units already delivered to it. */
  readonly mission: number;
  readonly missionDelivered: number;
  /** Rewards earned and penalties paid so far, and every unit delivered to contracts and missions. */
  readonly paidCents: number;
  readonly penaltyCents: number;
  readonly delivered: Inventory;
}

export const NO_CONTRACTS: ContractState = {
  offers: [], active: [], nextId: 1, refreshTick: 0, mission: 0, missionDelivered: 0, paidCents: 0, penaltyCents: 0, delivered: {},
};

/** Where a shipping dock sends its units: an accepted contract, or the current mission. */
export type ContractAssignment = number | 'mission';

export function missionsOf(progress: Progress): readonly Mission[] {
  return progress.career ? MISSIONS.career : MISSIONS.classic;
}

export function currentMission(progress: Progress, state: ContractState): Mission | null {
  return missionsOf(progress)[state.mission] ?? null;
}

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

/**
 * Offers of the board for month `index`: items the company can make (one of its unlocked machines makes
 * them) but cannot buy, that buyers order, each at most once, with a quantity, a premium and a due date drawn the same
 * way in every game for a given month and set of items.
 */
export function contractOffers(world: World, index: number, firstId: number): ContractOffer[] {
  const producers = producersOf(world);
  // Buyers order what the company makes and cannot buy: a bought unit resold at a premium would be free money.
  const orderable = orderableItems(world.progress, world.research);
  const candidates = ITEM_TYPES.filter(item => CONTRACT_ITEMS[item] && producers.has(item) && !orderable.has(item));
  const draw = random(Math.imul(index + 1, 2_654_435_761));
  const offers: ContractOffer[] = [];
  const pool = [...candidates];
  while (offers.length < CONTRACTS.offers && pool.length > 0) {
    const item = pool.splice(Math.floor(draw() * pool.length), 1)[0]!;
    const entry = CONTRACT_ITEMS[item]!;
    // Rewards in whole units of money.
    const units = entry.minUnits + Math.floor(draw() * (entry.maxUnits - entry.minUnits + 1));
    const premium = CONTRACTS.minPremium + Math.floor(draw() * (CONTRACTS.maxPremium - CONTRACTS.minPremium + 1));
    const months = CONTRACTS.minMonths + Math.floor(draw() * (CONTRACTS.maxMonths - CONTRACTS.minMonths + 1));
    offers.push({ id: firstId + offers.length, item, units, rewardCents: Math.ceil(entry.unitCents * units * premium / 10_000) * 100, months });
  }
  return offers;
}

/** Renews the board once a month. */
export function refreshContracts(world: World, state: ContractState, tick: number): ContractState {
  if (tick < state.refreshTick) return state;
  const index = Math.floor(tick / CONTRACTS.refreshTicks);
  const offers = contractOffers(world, index, state.nextId);
  return { ...state, offers, nextId: state.nextId + offers.length, refreshTick: (index + 1) * CONTRACTS.refreshTicks };
}

/** Whether a shipping dock assigned to `assignment` takes one more unit of `item`. */
export function contractTakes(progress: Progress, state: ContractState, assignment: ContractAssignment, item: ItemType): boolean {
  if (assignment === 'mission') {
    const mission = currentMission(progress, state);
    return mission !== null && mission.item === item && state.missionDelivered < mission.units;
  }
  const contract = state.active.find(candidate => candidate.id === assignment);
  return contract !== undefined && contract.item === item && contract.delivered < contract.units;
}

/**
 * One unit delivered to a contract or the mission. The last unit pays the reward: in full on time,
 * `latePercent` of it after the due date; a mission pays in full and the next one begins.
 */
export function deliverToContract(
  progress: Progress, state: ContractState, assignment: ContractAssignment, item: ItemType, tick: number,
): { state: ContractState; earnedCents: number } {
  const delivered = addItems(state.delivered, item, 1);
  if (assignment === 'mission') {
    const mission = currentMission(progress, state)!;
    if (state.missionDelivered + 1 < mission.units) return { state: { ...state, delivered, missionDelivered: state.missionDelivered + 1 }, earnedCents: 0 };
    return {
      state: { ...state, delivered, mission: state.mission + 1, missionDelivered: 0, paidCents: state.paidCents + mission.rewardCents },
      earnedCents: mission.rewardCents,
    };
  }
  const contract = state.active.find(candidate => candidate.id === assignment)!;
  if (contract.delivered + 1 < contract.units) {
    const active = state.active.map(candidate => candidate === contract ? { ...contract, delivered: contract.delivered + 1 } : candidate);
    return { state: { ...state, delivered, active }, earnedCents: 0 };
  }
  const earnedCents = tick > contract.dueTick ? Math.floor(contract.rewardCents * CONTRACTS.latePercent / 100) : contract.rewardCents;
  return {
    state: { ...state, delivered, active: state.active.filter(candidate => candidate !== contract), paidCents: state.paidCents + earnedCents },
    earnedCents,
  };
}

/** Penalty to abandon an accepted contract. */
export function abandonPenalty(contract: Contract): number {
  return Math.ceil(contract.rewardCents * CONTRACTS.abandonPercent / 10_000) * 100;
}

/** Shapes and bounds of a contract state; rewards never exceed the dearest premium. */
export function validContracts(progress: Progress, state: ContractState, tick: number): boolean {
  const counters = [state.nextId, state.refreshTick, state.mission, state.missionDelivered, state.paidCents, state.penaltyCents];
  if (counters.some(value => !Number.isSafeInteger(value) || value < 0) || state.nextId < 1) return false;
  if (state.refreshTick > tick + CONTRACTS.refreshTicks || state.offers.length > CONTRACTS.offers || state.active.length > CONTRACTS.maxActive) return false;
  const mission = currentMission(progress, state);
  if (state.mission > missionsOf(progress).length || (mission ? state.missionDelivered >= mission.units : state.missionDelivered !== 0)) return false;
  const ids = new Set<number>();
  const offersOk = state.offers.every(offer => {
    const entry = CONTRACT_ITEMS[offer.item];
    if (!entry || ids.has(offer.id) || offer.id >= state.nextId || offer.units < entry.minUnits || offer.units > entry.maxUnits) return false;
    ids.add(offer.id);
    return Number.isInteger(offer.months) && offer.months >= CONTRACTS.minMonths && offer.months <= CONTRACTS.maxMonths &&
      Number.isSafeInteger(offer.rewardCents) && offer.rewardCents > 0 && offer.rewardCents <= maxContractReward(offer.item, offer.units);
  });
  return offersOk && state.active.every(contract => {
    const entry = CONTRACT_ITEMS[contract.item];
    if (!entry || ids.has(contract.id) || contract.id >= state.nextId) return false;
    ids.add(contract.id);
    return Number.isInteger(contract.units) && contract.units >= entry.minUnits && contract.units <= entry.maxUnits &&
      Number.isInteger(contract.delivered) && contract.delivered >= 0 && contract.delivered < contract.units &&
      Number.isSafeInteger(contract.dueTick) && contract.dueTick > 0 &&
      Number.isSafeInteger(contract.rewardCents) && contract.rewardCents > 0 && contract.rewardCents <= maxContractReward(contract.item, contract.units);
  });
}
