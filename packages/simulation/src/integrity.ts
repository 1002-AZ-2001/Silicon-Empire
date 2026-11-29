import {
  CONVEYOR, ITEM_TYPES, MILESTONES, MILESTONE_IDS, PURCHASE, outputCapacity, RESEARCH, RESEARCH_IDS, SKILL_LEVELS, STAFF, SUPPLIERS,
  WORKSHOP, FLOOR_TYPES, LAND, CAREER, POWER, POWER_USE_KW, ROLES, WEAR, LOANS, LOAN_IDS, MARKET_PRICES,
  CLOCK, DEPOSIT_MACHINES, PLANT_BUFFERS, isRecipeMachine, recipesOf, POWER_PLANTS, isFluid, PROTOTYPE, RECEIVING_LEVELS, RESTOCK_MAX_LOTS, UPGRADE_LEVELS, isClockable, isComponentMachine, maxClock, ABROAD, CALENDAR, CAMPAIGN_SIZES, ENERGY, PLOTS, PLOT_IDS, plotBudget, STORAGE_UNITS, UTILITY_LEVELS, COMPETITION, MARKETING, MARKET_IDS, REGIONS, RIVALS, RIVAL_IDS, START_YEARS, SUBSIDIARY_PRODUCTS, TRANSPORT_MODES, designParts, designPower, eraIndex, eraOfYear, isBelt, isConveyor, isLowBuilding, sameDesign,
} from '@silicon-empire/game-data';
import type { ItemType, MarketId, MilestoneId, ProjectId, RivalId } from '@silicon-empire/game-data';
import { addItems, fitsInputStock, inventoryTotal, mergeInventories } from './inventory';
import type { Inventory } from './inventory';
import { createProgress, machineRecipe, milestoneAvailable, milestoneDone, modelUnlocked, orderableItems, rewardsEarned, unlockedMachines } from './progress';
import type { Progress } from './progress';
import {
  NO_RESEARCH, alternatePool, alternateUnlocked, holdCapacity, projectCost, projectTicks, prototypeCost, prototypeOffer, prototypesDone,
  researchAvailable, researchPartsDone, upgradeUnlocked,
} from './research';
import type { ResearchState } from './research';
import { salesAccounts, validSaleTerms } from './sales';
import { candidatesFor, postAccepts } from './staff';
import { validCompany } from './company';
import { regionOpen, transitTicks, validSubsidiarySettings } from './abroad';
import { careerDate, techAvailable, techSpent } from './career';
import { validContracts } from './contracts';
import { supplyBounds } from './competition';
import type { CareerState } from './career';
import { initialParcelsOf, landConnected, landSpent, ownsFootprint, ownsTile } from './land';
import { HOME_ONLY_MACHINES, allMachines, layoutsOf } from './sites';
import { MAX_TRANSFER_TICKS, placeOf, validRoute } from './transfers';
import type { Place } from './transfers';
import { MERGER_INPUTS, ROUTER_SIDES, buybackValue, depositFor, dockOutputs, filterSlots, fitsMap, footprintOf, landUnlocked, layersOf, machineUnlocked, refundedCents, validHouseChips, validSmartRules } from './world';
import type { Machine, World } from './world';

/** Milestones were completed in an order the rules allow, and deliveries match the remaining costs. */
/** Career state: licences bought in an allowed order, valid loans and counters. */
function checkCareer(career: CareerState, tick: number): boolean {
  const counters = [career.borrowedCents, career.repaidCents, career.missed, career.marketRevenueCents];
  if (counters.some(value => !Number.isSafeInteger(value) || value < 0)) return false;
  if (career.missed >= CAREER.maxMissed !== career.bankrupt) return false;
  if (!Number.isSafeInteger(career.retoolCents) || career.retoolCents < 0 || !START_YEARS.includes(career.startYear)) return false;
  // The calendar decides the latest era on sale; the lines never go back before the start era.
  if (career.released !== eraOfYear(careerDate(career, tick).year) || eraIndex(career.era) > eraIndex(career.released) ||
    eraIndex(career.era) < eraIndex(eraOfYear(career.startYear))) return false;
  if (!career.technologies.includes('computers') && career.era !== career.released) return false;
  if (!checkAbroad(career, tick) || !checkCompetition(career, tick)) return false;
  if (!validHouseChips(career.houseChips) ||
    (career.houseChips.length > 0 && !(career.technologies.includes('semiconductors') && career.technologies.includes('computers')))) {
    return false;
  }
  if (career.nextInstalment <= tick || career.nextInstalment - tick > STAFF.payPeriodTicks) return false;
  if (career.specialty === null ? career.technologies.length > 0 : career.technologies[0] !== career.specialty) return false;
  let replay: CareerState = { ...career, technologies: career.technologies.slice(0, 1) };
  for (const tech of career.technologies.slice(1)) {
    if (!techAvailable(replay, tech)) return false;
    replay = { ...replay, technologies: [...replay.technologies, tech] };
  }
  if (new Set(career.loans.map(loan => loan.offer)).size !== career.loans.length) return false;
  if (career.loans.some(loan => !LOAN_IDS.includes(loan.offer) || !Number.isInteger(loan.remaining) || loan.remaining < 1 ||
    loan.remaining > LOANS[loan.offer].months)) return false;
  return Object.entries(career.marketShipped).every(([item, count]) => MARKET_PRICES[item as ItemType] !== undefined && (count ?? 0) > 0);
}

/** Factories abroad: open regions, one each, valid settings; counters and shipments in range. */
function checkAbroad(career: CareerState, tick: number): boolean {
  const { abroad } = career;
  if ([abroad.spentCents, abroad.revenueCents].some(value => !Number.isSafeInteger(value) || value < 0)) return false;
  if (!Number.isSafeInteger(abroad.nextShipmentId) || abroad.nextShipmentId < 1) return false;
  if (abroad.subsidiaries.length > 0 && !career.technologies.includes('global')) return false;
  const regions = abroad.subsidiaries.map(subsidiary => subsidiary.region);
  if (new Set(regions).size !== regions.length) return false;
  // Every factory was bought: its cost is part of the spending.
  if (regions.reduce((total, region) => total + REGIONS[region].factoryCostCents, 0) > abroad.spentCents) return false;
  const month = CALENDAR.monthTicks;
  if (abroad.subsidiaries.some(subsidiary => !regionOpen(subsidiary.region, career.startYear, Math.max(0, subsidiary.nextRun - month)) ||
    !validSubsidiarySettings(subsidiary) || subsidiary.nextRun <= tick || subsidiary.nextRun - tick > month ||
    (subsidiary.product === 'pc-office-packaged' && !career.technologies.includes('computers')))) return false;
  let previous = 0;
  for (const shipment of abroad.shipments) {
    if (shipment.id <= previous || shipment.id >= abroad.nextShipmentId || !regions.includes(shipment.region) ||
      !Number.isSafeInteger(shipment.units) || shipment.units < 1 || shipment.dueTick <= tick ||
      shipment.dueTick - tick > Math.max(...TRANSPORT_MODES.map(mode => transitTicks(shipment.region, mode)), ABROAD.retryTicks) ||
      !validSubsidiarySettings({ product: shipment.item, destination: shipment.destination, mode: 'surface', dockId: shipment.dockId })) {
      return false;
    }
    previous = shipment.id;
  }
  return Object.entries(abroad.imported).every(([item, count]) => (SUBSIDIARY_PRODUCTS as readonly string[]).includes(item) && (count ?? 0) > 0);
}

/** Markets: prices in range, rivals entered by now with supplies in range, counters and calendar valid. */
function checkCompetition(career: CareerState, tick: number): boolean {
  const { competition } = career;
  const year = careerDate(career, tick).year;
  if (MARKET_IDS.some(market => {
    const price = competition.prices[market];
    return !Number.isInteger(price) || price < COMPETITION.minPercent || price > COMPETITION.maxPercent;
  })) return false;
  const counters = [competition.sold, competition.lastSold].flatMap(sold => Object.entries(sold));
  if (counters.some(([market, units]) => !MARKET_IDS.includes(market as MarketId) || !Number.isSafeInteger(units) || (units ?? 0) < 0)) return false;
  if (competition.nextMonth <= tick || competition.nextMonth - tick > CALENDAR.monthTicks || competition.nextMonth % CALENDAR.monthTicks !== 0) {
    return false;
  }
  const ids = competition.rivals.map(rival => rival.id);
  if (ids.some((id, index) => !RIVAL_IDS.includes(id) || RIVALS[id].entryYear > year || (index > 0 && RIVAL_IDS.indexOf(id) <= RIVAL_IDS.indexOf(ids[index - 1] as RivalId)))) {
    return false;
  }
  if (competition.rivals.some(rival => Object.entries(rival.supply).some(([market, units]) => {
    const bounds = MARKET_IDS.includes(market as MarketId) ? supplyBounds(market as MarketId) : null;
    return !bounds || RIVALS[rival.id].markets[market as MarketId] === undefined || !Number.isInteger(units) ||
      (units ?? 0) < bounds.min || (units ?? 0) > bounds.max;
  }))) return false;
  if (!competition.news.every(news => news.tick <= tick && RIVAL_IDS.includes(news.rival)) || competition.news.length > COMPETITION.maxNews) return false;
  return checkMarketing(competition, tick);
}

/** Reputation in range, one campaign per market at most, events of the right shape, counters valid. */
function checkMarketing(competition: CareerState['competition'], tick: number): boolean {
  const { reputation, campaigns, events, marketingSpentCents, rejectsSeen } = competition;
  if (!Number.isInteger(reputation) || reputation < 0 || reputation > MARKETING.reputation.max) return false;
  if (!Number.isSafeInteger(marketingSpentCents) || marketingSpentCents < 0 || !Number.isSafeInteger(rejectsSeen) || rejectsSeen < 0) return false;
  const markets = campaigns.map(campaign => campaign.market);
  if (new Set(markets).size !== markets.length || campaigns.some(campaign => !MARKET_IDS.includes(campaign.market) ||
    !CAMPAIGN_SIZES.includes(campaign.size) || !Number.isSafeInteger(campaign.endsTick) ||
    campaign.endsTick > tick + MARKETING.campaignMonths * CALENDAR.monthTicks)) return false;
  return events.length <= MARKETING.maxEvents && events.every(event => {
    const months = MARKETING.events[event.kind]?.months;
    if (months === undefined || !Number.isSafeInteger(event.tick) || event.tick > tick || event.endsTick !== event.tick + months * CALENDAR.monthTicks) return false;
    if (event.kind === 'shortage') return event.market === undefined && (MARKETING.shortageItems as readonly string[]).includes(event.item ?? '');
    if (event.kind === 'boom') return event.item === undefined && event.market !== undefined && MARKET_IDS.includes(event.market);
    return event.item === undefined && event.market === undefined;
  });
}

function checkProgress(progress: Progress, tick = 0): boolean {
  if (progress.career && (progress.sandbox || progress.completed.length > 0 || progress.active ||
    Object.keys(progress.delivered).length > 0 || !checkCareer(progress.career, tick))) return false;
  if (new Set(progress.completed).size !== progress.completed.length) return false;
  // The headquarters bonus is at most the Mk3 share of the rewards earned.
  const bonus = progress.rewardBonusCents;
  if (bonus !== undefined && (!Number.isSafeInteger(bonus) || bonus <= 0 ||
    bonus > Math.floor(rewardsEarned(progress) * UTILITY_LEVELS[3].rewardPercent / 100))) return false;
  let replay = createProgress(false);
  for (const id of progress.completed) {
    if (!MILESTONE_IDS.includes(id) || !milestoneAvailable(replay, id)) return false;
    replay = { ...replay, completed: [...replay.completed, id] };
  }
  if (progress.sandbox && (progress.completed.length > 0 || progress.active || Object.keys(progress.delivered).length > 0)) {
    return false;
  }
  if (progress.active && !milestoneAvailable(progress, progress.active)) return false;
  return Object.entries(progress.delivered).every(([id, delivered]) => {
    const milestone = id as MilestoneId;
    if (!MILESTONE_IDS.includes(milestone) || !delivered || !milestoneAvailable(progress, milestone)) return false;
    const cost = MILESTONES[milestone].cost;
    const units = ITEM_TYPES.filter(item => (delivered[item] ?? 0) > 0);
    // An unfinished milestone holds at least one delivery and never more than its cost.
    return units.length > 0 && !milestoneDone(progress, milestone) &&
      units.every(item => (delivered[item] ?? 0) <= (cost[item] ?? 0));
  });
}

/** Projects were finished in an allowed order; the analysis and deliveries match project costs. */
function checkResearch(progress: Progress, research: ResearchState): boolean {
  if (new Set(research.completed).size !== research.completed.length) return false;
  let replay: ResearchState = NO_RESEARCH;
  for (const id of research.completed) {
    if (!RESEARCH_IDS.includes(id) || !researchAvailable(progress, replay, id)) return false;
    replay = { ...replay, completed: [...replay.completed, id] };
  }
  if (!checkAlternates(progress, research)) return false;
  const { analysing, active } = research;
  if (analysing) {
    if (!isProject(analysing.id) || !researchAvailable(progress, { ...research, analysing: null }, analysing.id)) return false;
    if (!Number.isInteger(analysing.remaining) || analysing.remaining < 1 || analysing.remaining > projectTicks(analysing.id)) return false;
  }
  if (active && (active === analysing?.id || !researchAvailable(progress, research, active))) return false;
  return Object.entries(research.delivered).every(([id, delivered]) => {
    const project = id as ProjectId;
    if (!isProject(project) || !delivered || !researchAvailable(progress, research, project)) return false;
    const cost = projectCost(progress, research, project);
    const units = ITEM_TYPES.filter(item => (delivered[item] ?? 0) > 0);
    // Parts complete only while they wait for the running analysis to finish.
    return units.length > 0 && (!researchPartsDone(progress, research, project) || (project === active && analysing !== null)) &&
      units.every(item => (delivered[item] ?? 0) <= (cost[item] ?? 0));
  });
}

function isProject(id: string): id is ProjectId {
  return id === PROTOTYPE || (RESEARCH_IDS as readonly string[]).includes(id);
}

/** Kept alternatives come from the mode's pool, once each, and a waiting offer is the one the last prototype made. */
function checkAlternates(progress: Progress, research: ResearchState): boolean {
  const pool = alternatePool(progress);
  if (new Set(research.alternates).size !== research.alternates.length || research.alternates.some(machine => !pool.includes(machine))) return false;
  if (research.offer.length === 0) return true;
  if (research.analysing?.id === PROTOTYPE) return false;
  const expected = prototypeOffer(progress, { ...research, offer: [] });
  return research.offer.length === expected.length && research.offer.every((machine, index) => machine === expected[index]);
}

/** Parts consumed by prototypes already analysed and the one under analysis. */
function prototypeCosts(progress: Progress, research: ResearchState): Inventory[] {
  const analysed = Array.from({ length: prototypesDone(research) }, (_, index) => prototypeCost(progress, index));
  return research.analysing?.id === PROTOTYPE ? [...analysed, prototypeCost(progress, analysed.length)] : analysed;
}

/** Bills, cables and wear are consistent with the layout and the land owned. */
/** Electricity counters and calendar, and wear of machines standing on one of the layouts. */
function checkUtilities(world: World, layouts: readonly World[]): boolean {
  const { utilities } = world;
  if (!Number.isSafeInteger(utilities.spentCents) || utilities.spentCents < 0) return false;
  // The bill calendar only runs while utilities are on.
  if (utilities.enabled && (utilities.nextBill <= world.tick || utilities.nextBill - world.tick > POWER.billPeriodTicks)) return false;
  if (!utilities.enabled && (utilities.cut || Object.keys(world.wear).length > 0)) return false;
  return Object.entries(world.wear).every(([id, wear]) => {
    const layout = layouts.find(candidate => candidate.machines.some(machine => String(machine.id) === id));
    const machine = layout?.machines.find(candidate => String(candidate.id) === id);
    return layout !== undefined && machine !== undefined && POWER_USE_KW[machine.type] !== undefined &&
      machineRecipe(world, machine) !== undefined &&
      Number.isInteger(wear) && wear > 0 && wear <= WEAR.breakdown;
  });
}

const PAINTED_FLOORS: readonly string[] = FLOOR_TYPES.filter(floor => floor !== 'concrete');

/** Staff ids, pool, calendar and assignments are consistent with the machines of the world. */
function checkStaff(world: World): boolean {
  const { staff, tick } = world;
  const pool = candidatesFor(staff.pool, STAFF.maxPoolSize);
  let rank = 0;
  for (const candidate of staff.candidates) {
    while (rank < pool.length && pool[rank]?.id !== candidate.id) rank += 1;
    const original = pool[rank];
    if (!original || original.name !== candidate.name || original.skill !== candidate.skill || original.role !== candidate.role ||
      original.salaryCents !== candidate.salaryCents) return false;
    rank += 1;
  }
  if (!Number.isSafeInteger(staff.pool) || staff.pool < 0 || !Number.isSafeInteger(staff.paidCents) || staff.paidCents < 0 ||
    staff.nextPayday <= tick || staff.nextPayday - tick > STAFF.payPeriodTicks ||
    staff.nextPool <= tick || staff.nextPool - tick > STAFF.poolRefreshTicks ||
    staff.employees.length > STAFF.maxEmployees) return false;
  let previousId = 0;
  const operated = new Set<number>();
  for (const employee of staff.employees) {
    if (!Number.isSafeInteger(employee.id) || employee.id <= previousId || employee.id >= staff.nextEmployeeId ||
      !SKILL_LEVELS.includes(employee.skill) || !Number.isSafeInteger(employee.salaryCents) || employee.salaryCents <= 0 ||
      employee.name.length === 0 || !ROLES.includes(employee.role) ||
      !Number.isInteger(employee.morale) || employee.morale < 1 || employee.morale > 100) return false;
    previousId = employee.id;
    if (employee.machineId === null) continue;
    const machine = allMachines(world).find(candidate => candidate.id === employee.machineId);
    if (!machine || !postAccepts(employee.role, machine.type) || operated.has(machine.id)) return false;
    operated.add(machine.id);
  }
  return true;
}

/** Ids shared by every layout: machine and unit ids are unique across the company. */
interface LayoutIds {
  readonly machines: Set<number>;
  readonly items: Set<number>;
}

/**
 * Checks one layout, the home workshop or a site: land, floors, cables, buildings, stocks, belts,
 * routers and production. Returns the units it holds and the capital its buildings and land took.
 */
/** Charges only on batteries and UPS, within their capacity; breaker counters in range. */
function checkEnergy(world: World): boolean {
  const { charges, overloadTicks, trippedUntil } = world.energy;
  if (!Number.isInteger(overloadTicks) || overloadTicks < 0 || overloadTicks >= ENERGY.breaker.tripTicks ||
    !Number.isSafeInteger(trippedUntil) || trippedUntil < 0 || trippedUntil > world.tick + ENERGY.breaker.resetTicks) return false;
  return Object.entries(charges).every(([id, wh]) => {
    const unit = STORAGE_UNITS[world.machines.find(machine => String(machine.id) === id)?.type ?? 'storage'];
    return unit !== undefined && Number.isInteger(wh) && wh > 0 && wh <= unit.capacityKwh * 1000;
  });
}

function checkLayout(world: World, ids: LayoutIds): { held: Inventory; bookedCents: number } | null {
  if (!checkEnergy(world)) return null;
  // Burning plants: real plants of the layout, with no more ticks left than one set of fuel lasts.
  if (world.burners !== undefined && (!world.utilities.enabled || Object.keys(world.burners).length === 0 || Object.entries(world.burners).some(([id, remaining]) => {
    const plant = POWER_PLANTS[world.machines.find(machine => String(machine.id) === id)?.type ?? 'wall'];
    return !plant || !Number.isInteger(remaining) || remaining < 1 || remaining > plant.burnTicks;
  }))) return null;
  if (world.parcels.some((parcel, index) => !Number.isInteger(parcel) || parcel < 0 ||
    parcel >= LAND.gridColumns * LAND.gridRows || (index > 0 && parcel <= (world.parcels[index - 1] as number))) ||
    !landConnected(world) || (world.parcels.length > initialParcelsOf(world).length && !landUnlocked(world.progress))) return null;
  let previousPipe = -1;
  if (world.pipes !== undefined && world.pipes.length === 0) return null;
  for (const tile of world.pipes ?? []) {
    if (!Number.isInteger(tile) || tile <= previousPipe || tile >= world.columns * world.rows ||
      !ownsTile(world, { x: tile % world.columns, y: Math.floor(tile / world.columns) })) return null;
    previousPipe = tile;
  }
  let previousCable = -1;
  for (const tile of world.cables) {
    if (!Number.isInteger(tile) || tile <= previousCable || tile >= world.columns * world.rows ||
      !ownsTile(world, { x: tile % world.columns, y: Math.floor(tile / world.columns) })) return null;
    previousCable = tile;
  }
  const restockable = orderableItems(world.progress, world.research);
  for (const machine of world.machines) {
    if (machine.restock === undefined) continue;
    if (machine.type !== 'receiving' || machine.restock.length === 0 || machine.restock.length > RECEIVING_LEVELS[machine.level ?? 1].restockItems ||
      new Set(machine.restock).size !== machine.restock.length || machine.restock.some(item => !restockable.has(item))) return null;
  }
  const tiles = world.columns * world.rows;
  for (const [key, floor] of Object.entries(world.floors)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index >= tiles || String(index) !== key ||
      !PAINTED_FLOORS.includes(floor) || !ownsTile(world, { x: index % world.columns, y: Math.floor(index / world.columns) })) return null;
  }
  const unlocked = unlockedMachines(world.progress);
  // Each level holds one building per tile; an upper conveyor stands only over low buildings.
  const groundTiles = new Set<number>();
  const upperTiles = new Set<number>();
  const solidTiles = new Set<number>();
  const pillarTiles: number[] = [];
  const machines = new Map<string, Machine>();
  let previousId = 0;
  let bookedCents = landSpent(world);
  if (world.machines.filter(machine => machine.type === 'headquarters').length > 1) return null;
  if (world.region && world.machines.some(machine => HOME_ONLY_MACHINES.includes(machine.type))) return null;

  for (const machine of world.machines) {
    const footprint = footprintOf(machine);
    if (machine.id <= previousId || machine.id >= world.nextMachineId || ids.machines.has(machine.id) || !fitsMap(world, footprint) ||
      !ownsFootprint(world, footprint)) return null;
    if (!unlocked.has(machine.type) && !machineUnlocked(world, machine.type)) return null;
    if (machine.elevated !== undefined && (machine.elevated !== true || !isConveyor(machine.type) || !machineUnlocked(world, 'ramp-up'))) return null;
    // A deposit building stands on a deposit of its kind and carries its purity (and an extractor its ore);
    // no other building carries either.
    const deposit = DEPOSIT_MACHINES[machine.type] ? depositFor(world, machine.type, machine) : undefined;
    if (DEPOSIT_MACHINES[machine.type]
      ? !deposit || machine.purity !== deposit.purity || machine.ore !== (machine.type === 'extractor' ? deposit.ore : undefined)
      : machine.ore !== undefined || machine.purity !== undefined) return null;
    // Every level up to the machine's own must be open to it.
    if (machine.level !== undefined && (!UPGRADE_LEVELS.includes(machine.level) ||
      UPGRADE_LEVELS.some(level => level <= (machine.level ?? 1) && !upgradeUnlocked(world.progress, world.research, machine.type, level)))) {
      return null;
    }
    // Receiving docks: lots kept by the storekeeper, and one reserved item per output port at most.
    if (machine.restockLots !== undefined && (machine.type !== 'receiving' || !machine.restock || !Number.isInteger(machine.restockLots) ||
      machine.restockLots < 2 || machine.restockLots > RESTOCK_MAX_LOTS)) return null;
    if (machine.outputFilters !== undefined && (machine.type !== 'receiving' || machine.outputFilters.length !== dockOutputs(machine) ||
      machine.outputFilters.every(item => item === null) ||
      machine.outputFilters.some(item => item !== null && !ITEM_TYPES.includes(item)))) return null;
    if (machine.model && (!machineRecipe(world, machine) || !modelUnlocked(world.progress, machine.model))) {
      return null;
    }
    // A chosen recipe is one of the machine's, other than its default.
    if (machine.recipeId !== undefined && (!isRecipeMachine(machine.type) || !(machine.recipeId in recipesOf(machine.type)) ||
      machine.recipeId === Object.keys(recipesOf(machine.type))[0])) return null;
    // Clock speed within what the installed cadence modules allow; alternative recipes once unlocked.
    if (machine.modules !== undefined && (!isClockable(machine.type) || !Number.isInteger(machine.modules) ||
      machine.modules < 1 || machine.modules > CLOCK.maxModules)) return null;
    if (machine.clock !== undefined && (!isClockable(machine.type) || !Number.isInteger(machine.clock) || machine.clock === CLOCK.base ||
      machine.clock < CLOCK.min || machine.clock > maxClock(machine.modules ?? 0))) return null;
    if (machine.alternate !== undefined && (machine.alternate !== true || !isComponentMachine(machine.type) ||
      !alternateUnlocked(world.progress, world.research, machine.type))) return null;
    previousId = machine.id;
    ids.machines.add(machine.id);
    machines.set(String(machine.id), machine);
    bookedCents += machine.paidCents;

    const layers = layersOf(machine);
    for (let y = footprint.y; y < footprint.y + footprint.height; y++) {
      for (let x = footprint.x; x < footprint.x + footprint.width; x++) {
        const index = y * world.columns + x;
        if (layers.ground) {
          if (groundTiles.has(index)) return null;
          groundTiles.add(index);
          if (!isLowBuilding(machine.type)) solidTiles.add(index);
        }
        if (layers.upper) {
          if (upperTiles.has(index)) return null;
          upperTiles.add(index);
          if (!layers.ground) pillarTiles.push(index);
        }
      }
    }
  }
  if (pillarTiles.some(index => solidTiles.has(index))) return null;

  const orderable = orderableItems(world.progress, world.research);
  const reserved = new Map<string, number>();
  for (const delivery of world.deliveries) {
    const id = String(delivery.dockId);
    if (!machines.has(id)) continue;
    // A strike may have doubled the delivery time of lots ordered during it.
    const lead = SUPPLIERS[delivery.supplier].leadTicks * MARKETING.events.strike.leadFactor;
    if (machines.get(id)?.type !== 'receiving' || !orderable.has(delivery.item) ||
      delivery.dueTick <= world.tick || delivery.dueTick - world.tick > lead) return null;
    const units = (reserved.get(id) ?? 0) + PURCHASE.lotSize;
    const dock = machines.get(id);
    if (!dock || inventoryTotal(world.stocks[id] ?? {}) + units > holdCapacity(world.progress, world.research, dock)) return null;
    reserved.set(id, units);
  }

  let held: Inventory = {};
  for (const [id, stock] of Object.entries(world.stocks)) {
    const machine = machines.get(id);
    const total = inventoryTotal(stock);
    if (!machine || total === 0) return null;
    const recipe = machineRecipe(world, machine);
    const plant = POWER_PLANTS[machine.type];
    if (recipe) {
      if (!fitsInputStock(recipe, stock, machine.level)) return null;
    } else if (plant) {
      // A power plant holds its fuels, a few sets at most, and its waste.
      if (ITEM_TYPES.some(item => (stock[item] ?? 0) > (item === plant.waste ? PLANT_BUFFERS.waste : (plant.fuels[item] ?? 0) * PLANT_BUFFERS.fuelSets))) return null;
    } else if (ITEM_TYPES.some(item => (stock[item] ?? 0) > 0 && isFluid(item) !== (machine.type === 'fluid-tank'))) {
      // A tank holds fluids only; other stores never hold fluids.
      return null;
    } else if (total > holdCapacity(world.progress, world.research, machine)) {
      return null;
    }
    held = mergeInventories(held, stock);
  }

  for (const [id, state] of Object.entries(world.production)) {
    const machine = machines.get(id);
    const recipe = machine && machineRecipe(world, machine);
    if (!recipe) return null;
    const rejected = recipe.rejection?.item;
    if (!state.batch && inventoryTotal(state.output) === 0) return null;
    for (const item of ITEM_TYPES) {
      const count = state.output[item] ?? 0;
      if (count > outputCapacity(machine.level) || (count > 0 && item !== recipe.output && item !== rejected)) return null;
    }
    held = mergeInventories(held, state.output);
    if (state.batch) {
      const { item, remaining, duration } = state.batch;
      if (item !== recipe.output && item !== rejected) return null;
      // The clock speed, operator, wear and power fix a batch's duration when it starts.
      if (duration !== undefined && (!Number.isSafeInteger(duration) || duration < 1)) return null;
      if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining > (duration ?? recipe.ticks)) return null;
      held = addItems(held, item, 1);
    }
  }

  for (const [id, belt] of Object.entries(world.belts)) {
    const type = machines.get(id)?.type;
    if (!type || !isBelt(type) || belt.length === 0) return null;
    let ahead: number | null = null;
    for (const unit of belt) {
      if (ids.items.has(unit.id) || unit.id >= world.nextItemId) return null;
      if (unit.position < 0 || unit.position >= CONVEYOR.lengthUnits || !Number.isInteger(unit.position)) return null;
      if (ahead !== null && unit.position > ahead - CONVEYOR.spacingUnits) return null;
      ids.items.add(unit.id);
      ahead = unit.position;
      held = addItems(held, unit.item, 1);
    }
  }

  for (const [id, router] of Object.entries(world.routers)) {
    const type = machines.get(id)?.type;
    if (type !== 'splitter' && type !== 'merger' && type !== 'smart-splitter') return null;
    if (!Number.isInteger(router.cursor) || router.cursor < 0 || router.cursor > 2) return null;
    if (!router.held && router.cursor === 0) return null;
    if (router.held) {
      if (ids.items.has(router.held.id) || router.held.id >= world.nextItemId) return null;
      ids.items.add(router.held.id);
      held = addItems(held, router.held.item, 1);
    }
  }
  // Splitter filters: one per level, each for a different component; a merger priority needs Mk2.
  if (world.machines.some(machine => machine.filters && (machine.type !== 'splitter' || machine.filters.length === 0 ||
    machine.filters.length > filterSlots(machine) || new Set(machine.filters.map(filter => filter.item)).size !== machine.filters.length ||
    machine.filters.some(filter => !ITEM_TYPES.includes(filter.item) || !ROUTER_SIDES.includes(filter.output))))) return null;
  // Smart splitter rules: valid, and stored only when they differ from the default.
  if (world.machines.some(machine => machine.rules !== undefined && (machine.type !== 'smart-splitter' || !validSmartRules(machine.rules) ||
    machine.rules.every(rule => rule.mode === 'any')))) return null;
  if (world.machines.some(machine => machine.priority !== undefined &&
    (machine.type !== 'merger' || (machine.level ?? 1) < 2 || !MERGER_INPUTS.includes(machine.priority)))) return null;
  if (world.machines.some(machine => machine.route && (machine.type !== 'shipping' || !validRoute(machine.route) ||
    machine.route.to === placeOf(world.region)))) return null;
  return { held, bookedCents };
}

/** Transfers between existing sites, with valid ids, quantities and arrival ticks; routes towards existing sites. */
function checkTransfers(world: World): boolean {
  const { list, nextId, spentCents } = world.transfers;
  if (!Number.isSafeInteger(spentCents) || spentCents < 0 || !Number.isSafeInteger(nextId) || nextId < 1) return false;
  const places = new Set<Place>(['home', ...world.sites.map(site => site.region)]);
  let previous = 0;
  for (const transfer of list) {
    if (transfer.id <= previous || transfer.id >= nextId || !places.has(transfer.from) || !places.has(transfer.to) ||
      transfer.from === transfer.to || !ITEM_TYPES.includes(transfer.item) || !Number.isSafeInteger(transfer.units) || transfer.units < 1 ||
      !Number.isSafeInteger(transfer.dockId) || transfer.dockId < 1 ||
      transfer.dueTick <= world.tick || transfer.dueTick - world.tick > MAX_TRANSFER_TICKS) return false;
    previous = transfer.id;
  }
  return allMachines(world).every(machine => !machine.route || places.has(machine.route.to));
}

/** Sites: one per factory abroad, in the same order, each region once. */
function checkSites(world: World): boolean {
  if (world.region) return false;
  const factories = world.progress.career?.abroad.subsidiaries.map(subsidiary => subsidiary.region) ?? [];
  return world.sites.length === factories.length && world.sites.every((site, index) => site.region === factories[index]);
}

/**
 * Checks the rules a well-formed world always respects: unique ids, no overlap, unlocked buildings,
 * capacities, belt spacing, production states, progression, conservation of units and booked capital,
 * on the home workshop and on every site abroad.
 */
export function checkIntegrity(world: World): boolean {
  if (!checkProgress(world.progress, world.tick) || !checkResearch(world.progress, world.research) || !checkStaff(world)) return false;
  if (!checkSites(world)) return false;
  if (world.plot !== undefined && !PLOT_IDS.includes(world.plot)) return false;
  const layouts = layoutsOf(world);
  if (!checkUtilities(world, layouts) || !validCompany(world.company)) return false;
  const { active, completed } = world.sales;
  if (active && (!validSaleTerms(active.terms) || !modelUnlocked(world.progress, active.terms.model) ||
    !Number.isInteger(active.delivered) || active.delivered < 0 || active.delivered >= active.terms.units)) return false;
  // Only a career contract has a due date; it is late once that date has passed.
  if (active && (active.dueTick !== undefined || active.late !== undefined) && (!world.progress.career || active.dueTick === undefined ||
    !Number.isSafeInteger(active.dueTick) || active.dueTick > world.tick + MARKETING.contractTicks ||
    (active.late !== undefined && (active.late !== true || active.dueTick > world.tick)))) return false;
  if (active?.terms.design && (!world.design || !sameDesign(active.terms.design, world.design))) return false;
  if (completed.some(terms => !validSaleTerms(terms) || !modelUnlocked(world.progress, terms.model))) return false;
  const orderable = orderableItems(world.progress, world.research);
  if (world.design) {
    const power = designPower(world.design.spec);
    const parts = designParts(world.design.spec);
    if (!modelUnlocked(world.progress, 'custom') || power.required > power.available ||
      ITEM_TYPES.some(item => parts[item] && !orderable.has(item))) return false;
  }
  const { revenueCents, shipped } = salesAccounts(world.sales);
  const career = world.progress.career;
  const capitalCeiling = (career ? CAREER.initialCapitalCents + career.borrowedCents + career.marketRevenueCents + career.abroad.revenueCents
    : WORKSHOP.initialCapitalCents) +
    rewardsEarned(world.progress) + (world.progress.rewardBonusCents ?? 0) + revenueCents + (world.plot ? plotBudget(career !== undefined) : 0) +
    refundedCents(world.ledger) + world.contracts.paidCents;
  if (!validContracts(world.progress, world.contracts, world.tick)) return false;
  // Only home shipping docks without a route fill a contract, and only one they could have been given.
  if (world.machines.some(machine => machine.contract !== undefined && (machine.type !== 'shipping' || machine.route !== undefined ||
    (machine.contract !== 'mission' && (!Number.isSafeInteger(machine.contract) || machine.contract < 1 || machine.contract >= world.contracts.nextId))))) return false;
  if (world.sites.some(site => site.machines.some(machine => machine.contract !== undefined))) return false;
  if (!checkTransfers(world)) return false;
  let bookedCapital = world.capitalCents + world.ledger.purchaseSpentCents + world.staff.paidCents + world.transfers.spentCents +
    (career ? career.repaidCents + techSpent(career) + career.retoolCents + career.abroad.spentCents + career.competition.marketingSpentCents : 0) +
    world.utilities.spentCents + (world.plot ? PLOTS[world.plot].priceCents : 0) + world.contracts.penaltyCents;

  const ids: LayoutIds = { machines: new Set(), items: new Set() };
  // Goods between two sites are still the company's.
  let held: Inventory = world.transfers.list.reduce<Inventory>((total, transfer) => addItems(total, transfer.item, transfer.units), {});
  for (const layout of layouts) {
    const checked = checkLayout(layout, ids);
    if (!checked) return false;
    held = mergeInventories(held, checked.held);
    bookedCapital += checked.bookedCents;
    if (bookedCapital > capitalCeiling) return false;
  }
  // Every awaited lot is bound for a receiving dock of one of the layouts.
  if (world.deliveries.some(delivery => !layouts.some(layout => layout.machines.some(machine =>
    machine.id === delivery.dockId && machine.type === 'receiving')))) return false;

  const { purchased, produced, consumed, delivered, discarded } = world.ledger;
  // Units counted as finished on each layout were all produced.
  const finished = layouts.reduce<Inventory>((total, layout) => mergeInventories(total, layout.finished ?? {}), {});
  const entered = [purchased, produced, world.progress.career?.abroad.imported ?? {}].reduce(mergeInventories, {});
  // Units sold back left the company; each one was bought first.
  const refunded = world.ledger.refunded ?? {};
  if (ITEM_TYPES.some(item => (refunded[item] ?? 0) > (purchased[item] ?? 0) || ((refunded[item] ?? 0) > 0 && buybackValue(item, 1) === null))) return false;
  const left = [held, discarded, consumed, delivered, shipped, refunded, world.contracts.delivered, world.progress.career?.marketShipped ?? {}].reduce(mergeInventories, {});
  const completedCosts = world.progress.completed.map(id => MILESTONES[id].cost);
  const researchCosts = [
    ...world.research.completed.map(id => RESEARCH[id].cost),
    ...world.research.analysing && world.research.analysing.id !== PROTOTYPE ? [RESEARCH[world.research.analysing.id].cost] : [],
    ...prototypeCosts(world.progress, world.research),
    ...Object.values(world.research.delivered),
  ];
  const deliveredToMilestones = [...completedCosts, ...Object.values(world.progress.delivered), ...researchCosts]
    .reduce<Inventory>((total, inventory) => mergeInventories(total, inventory ?? {}), {});
  return ITEM_TYPES.every((item: ItemType) =>
    (entered[item] ?? 0) === (left[item] ?? 0) && (deliveredToMilestones[item] ?? 0) === (delivered[item] ?? 0) &&
    (finished[item] ?? 0) <= (produced[item] ?? 0));
}
