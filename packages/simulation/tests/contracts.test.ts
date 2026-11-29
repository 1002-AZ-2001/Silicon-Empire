import { CONTRACTS, MISSIONS } from '@silicon-empire/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, checkIntegrity, contractOffers, createWorld, orderableItems, step } from '../src';
import type { Command, World } from '../src';

function run(world: World, command: Command): World {
  const result = applyCommand(world, command);
  if (!result.ok) throw new Error(`${command.kind}: ${result.reason}`);
  return result.world;
}

function ticks(world: World, count: number): World {
  let current = world;
  for (let tick = 0; tick < count; tick++) {
    current = step(current);
    if (!checkIntegrity(current)) throw new Error(`Monde incohérent au tick ${current.tick}`);
  }
  return current;
}

/** Storage (1) holding `units` of an item, conveyor (2) and a shipping dock (3) facing north. */
function line(item: 'copper-foil' | 'pc-office-packaged', units: number): World {
  let world = ([
    { kind: 'build', type: 'storage', x: 10, y: 14, rotation: 0 },
    { kind: 'build', type: 'conveyor', x: 10, y: 13, rotation: 0 },
    { kind: 'build', type: 'shipping', x: 10, y: 11, rotation: 0 },
  ] satisfies Command[]).reduce(run, createWorld('sandbox'));
  world = { ...world, stocks: { 1: { [item]: units } }, ledger: { ...world.ledger, purchased: { [item]: units } } };
  return world;
}

describe('contrats', () => {
  it('propose chaque mois les mêmes offres pour un même mois et des objets fabricables', () => {
    const world = createWorld('sandbox');
    expect(contractOffers(world, 0, 1)).toEqual(world.contracts.offers);
    expect(contractOffers(world, 3, 10)).toEqual(contractOffers(world, 3, 10));
    expect(world.contracts.offers.every(offer => offer.rewardCents > 0 && offer.months >= CONTRACTS.minMonths)).toBe(true);
    // Never an item the company could buy and resell.
    expect(world.contracts.offers).toHaveLength(CONTRACTS.offers);
    const orderable = orderableItems(world.progress, world.research);
    expect(world.contracts.offers.some(offer => orderable.has(offer.item))).toBe(false);
    // A classic workshop at its start only makes raw materials with its refiners, none of them on sale yet.
    const classic = createWorld('progression');
    expect(classic.contracts.offers.map(offer => offer.item).sort()).toEqual(['ceramic-powder', 'copper-foil', 'ferrite-core']);
  });

  it('accepte une offre, la remplit par un quai affecté et paie la prime à l’heure', () => {
    let world = line('copper-foil', 40);
    const offer = { id: world.contracts.nextId, item: 'copper-foil' as const, units: 40, rewardCents: 100_000, months: 1 };
    world = { ...world, contracts: { ...world.contracts, offers: [offer], nextId: offer.id + 1 } };
    world = run(world, { kind: 'accept-contract', offer: offer.id });
    expect(world.contracts.active).toHaveLength(1);
    world = run(world, { kind: 'assign-contract', id: 3, contract: offer.id });
    const capital = world.capitalCents;
    world = ticks(world, 1_200);
    expect(world.contracts.active).toEqual([]);
    expect(world.capitalCents).toBe(capital + offer.rewardCents);
    expect(world.contracts.delivered).toEqual({ 'copper-foil': 40 });
  });

  it('paie moitié prix après l’échéance et fait payer l’abandon', () => {
    let world = line('copper-foil', 40);
    const late = { id: world.contracts.nextId, item: 'copper-foil' as const, units: 40, rewardCents: 100_000, months: 1 };
    const other = { id: late.id + 1, item: 'copper-foil' as const, units: 50, rewardCents: 50_000, months: 2 };
    world = { ...world, contracts: { ...world.contracts, offers: [late, other], nextId: other.id + 1 } };
    world = run(world, { kind: 'accept-contract', offer: late.id });
    world = run(world, { kind: 'accept-contract', offer: other.id });
    // The due date passes before the dock is assigned.
    world = { ...world, contracts: { ...world.contracts, active: world.contracts.active.map(contract => contract.id === late.id ? { ...contract, dueTick: 1 } : contract) } };
    world = run(world, { kind: 'assign-contract', id: 3, contract: late.id });
    const capital = world.capitalCents;
    world = ticks(world, 1_200);
    expect(world.capitalCents).toBe(capital + 50_000);
    const before = world.capitalCents;
    world = run(world, { kind: 'abandon-contract', contract: other.id });
    expect(world.capitalCents).toBe(before - Math.ceil(50_000 * CONTRACTS.abandonPercent / 100));
    expect(checkIntegrity(world)).toBe(true);
  });

  it('enchaîne les missions et refuse une affectation impossible', () => {
    let world = line('pc-office-packaged', 30);
    const first = MISSIONS.classic[0]!;
    world = run(world, { kind: 'assign-contract', id: 3, contract: 'mission' });
    const capital = world.capitalCents;
    world = ticks(world, 1_200);
    expect(world.contracts.mission).toBe(1);
    expect(world.capitalCents).toBe(capital + first.rewardCents);
    expect(world.contracts.missionDelivered).toBe(30 - first.units);
    expect(applyCommand(world, { kind: 'assign-contract', id: 3, contract: 999 })).toEqual({ ok: false, reason: 'contract-unavailable' });
    expect(applyCommand(world, { kind: 'assign-contract', id: 1, contract: 'mission' })).toEqual({ ok: false, reason: 'not-a-dock' });
  });
});
