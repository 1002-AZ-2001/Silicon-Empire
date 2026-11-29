import {
  CALENDAR, CAMPAIGN_SIZES, CAREER, CUSTOM_ITEMS, MARKETING, MARKET_IDS, campaignCost, reputationPercent, HOUSE_CHIPS, REGIONS, FLOOR_COST_CENTS, LOANS, SPECIALTIES, TECHNOLOGIES, FLOOR_TYPES, ITEMS, ITEM_TYPES, LAND, MACHINES, MAX_LINE_LENGTH, POWER, PURCHASE, STAFF, SUPPLIERS, UPGRADE_COSTS, WEAR,
  BUYBACK_PERCENT, CONTRACTS, DEPOSIT_MACHINES, PIPES, isRecipeMachine, recipesOf, RECEIVING_LEVELS, RESTOCK_MAX_LOTS, CLOCK, SMART_ITEMS_PER_OUTPUT, SMART_MODES, isClockable, isComponentMachine, maxClock, ELEVATED, PLOTS, PLOT_EFFECTS, plotBudget, UTILITY_LEVELS, WORKSHOP, designParts, designPower, isBelt, isConveyor, isLineType, isLowBuilding, isRamp, marketOfModel, obsolescence, pcDesignSchema, recipeOf, saleOffer,
} from '@silicon-empire/game-data';
import type {
  Direction, EraId, FloorType, HouseChip, RegionId, ItemType, StartYear, LineType, LoanId, MachineType, Specialty, TechId, UpgradeLevel, MilestoneId, PcDesign, ProductModel, PublishedDesign, ProjectId,
  ComponentMachine, SmartMode, SupplierId, CampaignSize, Deposit, MarketId, OreType, PlotId, Purity,
} from '@silicon-empire/game-data';
import { addItems, fitsInputStock, inventoryTotal, mergeInventories } from './inventory';
import type { Inventory } from './inventory';
import { chipsOf, createCareerProgress, createProgress, eraOf, machineRecipe, milestoneAvailable, modelUnlocked, orderableItems, unlockedMachines } from './progress';
import type { Progress } from './progress';
import { activeCampaign, activeEvents } from './competition';
import { NO_RESEARCH, alternateUnlocked, capacityOf, holdCapacity, researchAvailable, researchMachines, upgradeUnlocked } from './research';
import type { ResearchState } from './research';
import type { Sales } from './sales';
import { assignBaseOperators, createStaff, postAccepts, severance, staffRequired } from './staff';
import type { Employee, StaffState } from './staff';
import type { Floors } from './rooms';
import { regionOpen, validSubsidiarySettings } from './abroad';
import { HOME_ONLY_MACHINES, SITE_LAYOUT_KEYS, allMachines, createSite, layoutAt, regionalMaterialPercent, siteOf, siteView, withSite } from './sites';
import { NO_TRANSFERS, validRoute } from './transfers';
import { NO_CONTRACTS, abandonPenalty, currentMission, refreshContracts } from './contracts';
import type { Contract, ContractAssignment, ContractState } from './contracts';
import type { Place, Route, TransferState } from './transfers';
import type { Site } from './sites';
import type { Subsidiary } from './abroad';
import { eraAdoptable, erasBehind, loanAvailable, payoff, retoolCost, techAvailable } from './career';
import type { CareerState } from './career';
import { DEFAULT_COMPANY, roleUnlocked, salesBonusPercent, upgradeCost, validCompany } from './company';
import type { Company } from './company';
import { ownsFootprint, ownsTile, parcelForSale, parcelPrice } from './land';

export const ROTATIONS = [0, 1, 2, 3] as const satisfies readonly Direction[];
export type Rotation = (typeof ROTATIONS)[number];

export interface Tile {
  readonly x: number;
  readonly y: number;
}

export interface Placement extends Tile {
  readonly type: MachineType;
  readonly rotation: Rotation;
  /** Conveyors only: on pillars, on the upper level. */
  readonly elevated?: boolean;
}

/** Outputs of a splitter, relative to the direction it faces. */
export const ROUTER_SIDES = ['left', 'front', 'right'] as const;
export type RouterSide = (typeof ROUTER_SIDES)[number];

/** Sends every unit of one component to one splitter output; other units share the remaining outputs. */
/** Rule of one output of a smart splitter; `items` only with the `items` mode. */
export interface SmartRule {
  readonly mode: SmartMode;
  readonly items?: readonly ItemType[];
}

export interface RouterFilter {
  readonly item: ItemType;
  readonly output: RouterSide;
}

/** Inputs of a merger, in the order it serves them. */
export const MERGER_INPUTS = ['left', 'back', 'right'] as const;
export type MergerInput = (typeof MERGER_INPUTS)[number];

/** Filters a splitter can hold: one per level. */
export function filterSlots(machine: Pick<Machine, 'level'>): number {
  return UTILITY_LEVELS[machine.level ?? 1].filters;
}

export interface Machine extends Placement {
  readonly id: number;
  readonly paidCents: number;
  /** Splitters only: one filter per level, each for a different component. */
  readonly filters?: readonly RouterFilter[];
  /** Smart splitters: the rule of the left, front and right outputs. Absent: every output takes any unit. */
  readonly rules?: readonly [SmartRule, SmartRule, SmartRule];
  /** Mergers from Mk2: the input served first whenever it has a unit. */
  readonly priority?: MergerInput;
  /** Extractors: ore and purity of the deposit they stand on. */
  readonly ore?: OreType;
  readonly purity?: Purity;
  /** Production machines only. Defaults to office, including in older saved workshops. */
  readonly model?: ProductModel;
  /** Production machines and extractors: clock speed in percent (absent: 100) and cadence modules installed. */
  readonly clock?: number;
  readonly modules?: number;
  /** Recipe machines: the recipe chosen (v0.31.0); absent means the first one. */
  readonly recipeId?: string;
  /** Component machines and refiners: runs its unlocked alternative recipe. */
  readonly alternate?: true;
  /** Production machines upgraded after research or licences run their batches faster. Absent means Mk1. */
  readonly level?: UpgradeLevel;
  /** Receiving docks: items its storekeeper keeps in stock, four to eight with the dock's level. */
  readonly restock?: readonly ItemType[];
  /** Receiving docks: lots of each restocked item kept in stock (absent: one), at most `RESTOCK_MAX_LOTS`. */
  readonly restockLots?: number;
  /** Receiving docks: item reserved to each output port, in port order; null leaves a port free. */
  readonly outputFilters?: readonly (ItemType | null)[];
  /** Shipping docks of the home workshop: the contract or the mission they fill (v0.31.0). */
  readonly contract?: ContractAssignment;
  /** Shipping docks: sends what it gathers to a receiving dock of another site. */
  readonly route?: Route;
}

/** Unit held by a splitter or merger, and the side it serves next. */
export interface RouterState {
  readonly held: { readonly id: number; readonly item: ItemType } | null;
  /** Index in left, front/back, right order of the next output (splitter) or input (merger) to try. */
  readonly cursor: number;
}

export interface Footprint extends Tile {
  readonly width: number;
  readonly height: number;
}

/** A unit travelling on a conveyor. Position runs from 0 (entry edge) to the belt length minus 1. */
export interface BeltItem {
  readonly id: number;
  readonly item: ItemType;
  readonly position: number;
}

/**
 * Units entering and leaving the workshop. For every item type:
 * purchased + produced = held (stocks, belts, routers, production) + discarded + consumed + delivered.
 */
export interface Ledger {
  readonly purchased: Inventory;
  readonly discarded: Inventory;
  readonly purchaseSpentCents: number;
  /** Units made by production machines, counted when a batch starts. */
  readonly produced: Inventory;
  /** Recipe inputs used by production machines. */
  readonly consumed: Inventory;
  /** Units delivered to the headquarters for milestones. */
  readonly delivered: Inventory;
  /** Bought units taken out of a machine and sold back to the supplier (v0.29.0). */
  readonly refunded?: Inventory;
}

/** State of a production machine. Its input buffer is its entry in `stocks`. */
export interface ProductionState {
  /** Unit being made: its inputs are already consumed. Batches saved before v0.27.0 lack their full duration. */
  readonly batch: { readonly item: ItemType; readonly remaining: number; readonly duration?: number } | null;
  /** Finished units waiting for the output port. */
  readonly output: Inventory;
}

export interface PendingDelivery {
  readonly dockId: number;
  readonly item: ItemType;
  readonly supplier: SupplierId;
  readonly dueTick: number;
}

export interface World {
  readonly columns: number;
  readonly rows: number;
  readonly tick: number;
  readonly capitalCents: number;
  readonly nextMachineId: number;
  readonly nextItemId: number;
  /** Building layout, in ascending id order. Unchanged by ticks. */
  readonly machines: readonly Machine[];
  /** Machine inventories by machine id. Empty inventories are absent. */
  readonly stocks: Readonly<Record<string, Inventory>>;
  /** Units on each conveyor by conveyor id, front unit first. Empty belts are absent. */
  readonly belts: Readonly<Record<string, readonly BeltItem[]>>;
  /** Splitter and merger states by machine id. Empty routers with cursor 0 are absent. */
  readonly routers: Readonly<Record<string, RouterState>>;
  /** Production machine states by machine id. Idle machines with an empty output are absent. */
  readonly production: Readonly<Record<string, ProductionState>>;
  /** Units that have reached the finished buffer of a machine on this layout (v0.27.0). */
  readonly finished?: Inventory;
  readonly progress: Progress;
  readonly sales: Sales;
  readonly design: PublishedDesign | null;
  readonly deliveries: readonly PendingDelivery[];
  readonly research: ResearchState;
  readonly staff: StaffState;
  /** Painted floors by tile index; concrete tiles are absent. */
  readonly floors: Floors;
  /** Owned parcels in ascending order. Buildings and floors stay on owned land. */
  readonly parcels: readonly number[];
  /** Electricity, bills and wear. Disabled for workshops saved before v0.11.0. */
  readonly utilities: Utilities;
  /** Tiles with a cable, in ascending order. Cables lie under buildings and conveyors. */
  readonly cables: readonly number[];
  /** Tiles with a pipe, in ascending order (v0.31.0); absent when none. Pipes lie under buildings. */
  readonly pipes?: readonly number[];
  /** Power plants burning their fuel: ticks left by plant id (v0.31.0); absent when none burns. */
  readonly burners?: Readonly<Record<string, number>>;
  /** Battery charges and breaker of this layout. */
  readonly energy: EnergyState;
  /** Plot bought at the start (v0.26.0); absent means the old workshop plot. */
  readonly plot?: PlotId;
  /** Wear of production machines by machine id. New machines are absent. */
  readonly wear: Readonly<Record<string, number>>;
  /** Brand colour and emblem. */
  readonly company: Company;
  readonly ledger: Ledger;
  /** Buildable factories abroad, in purchase order. */
  readonly sites: readonly Site[];
  /** Goods on their way between the company's sites. */
  readonly transfers: TransferState;
  /** Contracts board, accepted orders and missions (v0.31.0). */
  readonly contracts: ContractState;
  /** Set only on the view of a site (`siteView`): the region whose layout this world shows. */
  readonly region?: RegionId;
}

/** One tile of a conveyor line; the direction is the rotation. */
export interface LineTile extends Tile {
  readonly rotation: Rotation;
}

export type Command =
  | ({ readonly kind: 'build' } & Placement)
  /** With `ramps`, an upper line starting or ending above free ground gets a ramp up or down there. */
  | { readonly kind: 'build-line'; readonly tiles: readonly LineTile[]; readonly type?: LineType; readonly elevated?: boolean; readonly ramps?: boolean }
  | { readonly kind: 'paint-floor'; readonly tiles: readonly Tile[]; readonly floor: FloorType }
  | { readonly kind: 'buy-parcel'; readonly parcel: number }
  | { readonly kind: 'lay-cable'; readonly tiles: readonly Tile[] }
  | { readonly kind: 'remove-cable'; readonly tiles: readonly Tile[] }
  | { readonly kind: 'lay-pipe'; readonly tiles: readonly Tile[] }
  | { readonly kind: 'remove-pipe'; readonly tiles: readonly Tile[] }
  | { readonly kind: 'repair'; readonly id: number }
  | { readonly kind: 'set-restock'; readonly id: number; readonly items: readonly ItemType[]; readonly lots?: number }
  | { readonly kind: 'set-output-filter'; readonly id: number; readonly port: number; readonly item: ItemType | null }
  | { readonly kind: 'brand'; readonly company: Company }
  | { readonly kind: 'choose-specialty'; readonly specialty: Specialty }
  | { readonly kind: 'take-loan'; readonly offer: LoanId }
  | { readonly kind: 'repay-loan'; readonly offer: LoanId }
  | { readonly kind: 'buy-tech'; readonly tech: TechId }
  | { readonly kind: 'adopt-era'; readonly era: EraId }
  | { readonly kind: 'buy-factory'; readonly region: RegionId }
  | { readonly kind: 'set-house-chips'; readonly chips: readonly HouseChip[] }
  | { readonly kind: 'launch-campaign'; readonly market: MarketId; readonly size: CampaignSize }
  | { readonly kind: 'at-site'; readonly region: RegionId; readonly command: SiteCommand }
  | { readonly kind: 'set-route'; readonly from: Place; readonly id: number; readonly route: Route | null }
  | ({ readonly kind: 'set-subsidiary'; readonly region: RegionId } & SubsidiarySettings)
  | { readonly kind: 'select-milestone'; readonly milestone: MilestoneId | null }
  | { readonly kind: 'select-research'; readonly research: ProjectId | null }
  | { readonly kind: 'upgrade'; readonly id: number }
  | { readonly kind: 'start-sale'; readonly model: ProductModel }
  | { readonly kind: 'cancel-sale' }
  | { readonly kind: 'publish-design'; readonly spec: PcDesign }
  /** Sets filter `slot` of a splitter (the next free slot adds one), or removes it with `null`. */
  | { readonly kind: 'configure'; readonly id: number; readonly filter: RouterFilter | null; readonly slot?: number }
  | { readonly kind: 'set-priority'; readonly id: number; readonly input: MergerInput | null }
  | { readonly kind: 'set-rules'; readonly id: number; readonly rules: readonly [SmartRule, SmartRule, SmartRule] }
  | { readonly kind: 'set-product-model'; readonly id: number; readonly model: ProductModel }
  | { readonly kind: 'set-clock'; readonly id: number; readonly clock: number }
  | { readonly kind: 'set-modules'; readonly id: number; readonly modules: number }
  | { readonly kind: 'set-recipe'; readonly id: number; readonly alternate: boolean }
  | { readonly kind: 'choose-recipe'; readonly id: number; readonly recipe: string }
  /** Takes units out of a machine's input buffer: to a dock or storage of the site with room, or sold back. */
  | { readonly kind: 'take-out'; readonly id: number; readonly item: ItemType; readonly count: number; readonly mode: 'recover' | 'sell' }
  | { readonly kind: 'choose-alternate'; readonly machine: ComponentMachine }
  | { readonly kind: 'accept-contract'; readonly offer: number }
  | { readonly kind: 'abandon-contract'; readonly contract: number }
  | { readonly kind: 'assign-contract'; readonly id: number; readonly contract: ContractAssignment | null }
  | { readonly kind: 'rotate'; readonly id: number }
  | { readonly kind: 'demolish'; readonly id: number }
  | { readonly kind: 'demolish-many'; readonly ids: readonly number[] }
  | ({ readonly kind: 'move'; readonly id: number } & Tile & { readonly rotation: Rotation })
  | { readonly kind: 'order'; readonly id: number; readonly item: ItemType; readonly supplier?: SupplierId }
  | { readonly kind: 'purchase'; readonly id: number; readonly lines: readonly PurchaseLine[] }
  | { readonly kind: 'hire'; readonly candidate: number }
  | { readonly kind: 'fire'; readonly employee: number }
  | { readonly kind: 'assign'; readonly employee: number; readonly machine: number | null };

/** Commands that change the layout of one site: the same as at the home workshop. */
export const SITE_COMMAND_KINDS = [
  'build', 'build-line', 'paint-floor', 'buy-parcel', 'lay-cable', 'remove-cable', 'lay-pipe', 'remove-pipe', 'repair', 'set-restock', 'set-output-filter', 'configure', 'set-priority', 'set-rules',
  'set-product-model', 'set-clock', 'set-modules', 'set-recipe', 'choose-recipe', 'take-out', 'rotate', 'demolish', 'demolish-many', 'move', 'order', 'purchase', 'upgrade',
] as const;
export type SiteCommand = Extract<Command, { readonly kind: (typeof SITE_COMMAND_KINDS)[number] }>;

/** One line of a shop order: `lots` lots of one component from one supplier. */
export interface PurchaseLine {
  readonly item: ItemType;
  readonly supplier: SupplierId;
  readonly lots: number;
}

type FootprintError = 'out-of-bounds' | 'occupied' | 'not-owned';
type BuildError = FootprintError | 'insufficient-funds' | 'id-limit' | 'invalid-line' | 'locked' | 'unique' | 'not-elevatable' | 'no-deposit';
type OrderError = 'not-a-dock' | 'insufficient-funds' | 'dock-full' | 'id-limit' | 'locked' | 'empty-order' | 'invalid-order';
type ModelError = 'not-a-producer' | 'locked' | 'production-busy' | 'incompatible-inputs' | 'design-required';
type SaleError = 'no-shipping-dock' | 'sale-in-progress' | 'sale-already-shipped';
type DesignError = 'design-invalid' | 'design-power' | 'design-in-use';
export type CommandError = BuildError | OrderError | ModelError | SaleError | DesignError |
  'missing-machine' | 'not-a-splitter' | 'milestone-unavailable' | 'deliveries-pending' |
  'research-unavailable' | 'not-upgradable' | 'missing-candidate' | 'missing-employee' | 'staff-full' | 'not-staffed' |
  'parcel-unavailable' | 'not-career' | 'specialty-chosen' | 'loan-unavailable' | 'tech-unavailable' | 'bankrupt' | 'era-unavailable' | 'region-unavailable' | 'subsidiary-invalid' |
  'not-worn' | 'campaign-running' | 'not-clockable' | 'invalid-clock' | 'recipe-locked' | 'not-offered' | 'nothing-to-take' | 'no-room' | 'not-refundable' | 'invalid-rules' | 'contract-unavailable';

export type CommandResult =
  | { readonly ok: true; readonly world: World; readonly machine: Machine | null }
  | { readonly ok: false; readonly reason: CommandError };

export const EMPTY_LEDGER: Ledger = {
  purchased: {}, discarded: {}, purchaseSpentCents: 0, produced: {}, consumed: {}, delivered: {},
};

/** A new workshop. Sandbox mode unlocks everything; progression mode starts at tier 0. */
export type GameMode = 'sandbox' | 'progression' | 'career';

/** Energy stored in each battery or UPS of a layout, in Wh, and its breaker. */
export interface EnergyState {
  readonly charges: Readonly<Record<string, number>>;
  /** Ticks in a row above the breaker limit. */
  readonly overloadTicks: number;
  /** While the tick is below this, the breaker is open and nothing on the layout gets power. */
  readonly trippedUntil: number;
}

export const NO_ENERGY: EnergyState = { charges: {}, overloadTicks: 0, trippedUntil: 0 };

export interface Utilities {
  /** Machines need power and wear out. */
  readonly enabled: boolean;
  /** The last bill was not paid: grid connections deliver nothing until the next one is. */
  readonly cut: boolean;
  readonly nextBill: number;
  /** Bills and repairs paid. */
  readonly spentCents: number;
}

/**
 * `utilities` turns on electricity and wear; the game turns it on for new workshops. `startYear` sets
 * the calendar of a career, by default in the modern era.
 */
export function createWorld(
  mode: GameMode = 'sandbox', { utilities = false, startYear, plot }: { utilities?: boolean; startYear?: StartYear; plot?: PlotId } = {},
): World {
  // The plot budget pays for the chosen plot: the old workshop plot leaves the usual capital.
  const land = plot ? plotBudget(mode === 'career') - PLOTS[plot].priceCents : 0;
  const world: World = {
    ...(plot ? { plot } : {}),
    columns: WORKSHOP.columns,
    rows: WORKSHOP.rows,
    tick: 0,
    capitalCents: (mode === 'career' ? CAREER.initialCapitalCents : WORKSHOP.initialCapitalCents) + land,
    nextMachineId: 1,
    nextItemId: 1,
    machines: [],
    stocks: {},
    belts: {},
    routers: {},
    production: {},
    progress: mode === 'career' ? createCareerProgress(0, startYear) : createProgress(mode === 'sandbox'),
    sales: { active: null, completed: [] },
    design: null,
    deliveries: [],
    research: NO_RESEARCH,
    staff: createStaff(),
    floors: {},
    parcels: [...(plot ? PLOTS[plot].parcels : LAND.initialParcels)],
    utilities: { enabled: utilities, cut: false, nextBill: POWER.billPeriodTicks, spentCents: 0 },
    cables: [],
    energy: NO_ENERGY,
    wear: {},
    company: DEFAULT_COMPANY,
    ledger: EMPTY_LEDGER,
    sites: [],
    transfers: NO_TRANSFERS,
    contracts: NO_CONTRACTS,
  };
  // The first contracts board is on offer from the start.
  return { ...world, contracts: refreshContracts(world, NO_CONTRACTS, 0) };
}

/** Buildings available now: unlocked by milestones or by research. */
export function machineUnlocked(world: Pick<World, 'progress' | 'research'>, type: MachineType): boolean {
  return unlockedMachines(world.progress).has(type) || researchMachines(world.progress, world.research).includes(type);
}

export function turnClockwise(rotation: Rotation): Rotation {
  return ROTATIONS[rotation + 1] ?? ROTATIONS[0];
}

export function footprintOf({ type, rotation, x, y }: Placement): Footprint {
  const { width, height } = MACHINES[type];
  const sideways = rotation % 2 === 1;
  return { x, y, width: sideways ? height : width, height: sideways ? width : height };
}

export function fitsMap(world: Pick<World, 'columns' | 'rows'>, footprint: Footprint): boolean {
  const { x, y, width, height } = footprint;
  return (
    Number.isInteger(x) && Number.isInteger(y) &&
    x >= 0 && y >= 0 && x + width <= world.columns && y + height <= world.rows
  );
}

function containsTile(rectangle: Footprint, tile: Tile): boolean {
  return tile.x >= rectangle.x && tile.x < rectangle.x + rectangle.width &&
    tile.y >= rectangle.y && tile.y < rectangle.y + rectangle.height;
}

function footprintsIntersect(a: Footprint, b: Footprint): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width &&
    a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Levels a building takes: ramps both, upper conveyors the upper one, everything else the ground. */
export function layersOf(placement: Pick<Placement, 'type' | 'elevated'>): { readonly ground: boolean; readonly upper: boolean } {
  if (isRamp(placement.type)) return { ground: true, upper: true };
  return placement.elevated ? { ground: false, upper: true } : { ground: true, upper: false };
}

/**
 * Whether two buildings cannot share their tiles: they meet on a level, or an upper conveyor would
 * stand over something other than a belt, a splitter, a merger, a wall or a door.
 */
export function clashes(a: Placement, b: Placement): boolean {
  if (!footprintsIntersect(footprintOf(a), footprintOf(b))) return false;
  const first = layersOf(a);
  const second = layersOf(b);
  if ((first.ground && second.ground) || (first.upper && second.upper)) return true;
  return (first.upper && !isLowBuilding(b.type)) || (second.upper && !isLowBuilding(a.type));
}

/** Building at a tile; `upper` looks at the upper level first, otherwise the ground comes first. */
export function machineAt(world: Pick<World, 'machines'>, tile: Tile, upper = false): Machine | undefined {
  const here = world.machines.filter(machine => containsTile(footprintOf(machine), tile));
  return here.find(machine => layersOf(machine)[upper ? 'upper' : 'ground']) ?? here[0];
}

/** Price of a building: an upper conveyor costs its pillars too. */
export function buildCost(placement: Pick<Placement, 'type' | 'elevated'>): number {
  return MACHINES[placement.type].costCents * (placement.elevated ? ELEVATED.costFactor : 1);
}

function checkFootprint(world: World, placement: Placement, ignoreId?: number): FootprintError | null {
  const footprint = footprintOf(placement);
  if (!fitsMap(world, footprint)) return 'out-of-bounds';
  if (!ownsFootprint(world, footprint)) return 'not-owned';
  if (world.machines.some(machine => machine.id !== ignoreId && clashes(machine, placement))) return 'occupied';
  return null;
}

/**
 * A building moves for free with everything it holds: stock, units on a belt, level, settings and
 * operator. A batch being made keeps it in place, and so do lots on their way to a dock.
 */
export function checkMove(world: World, machine: Machine, placement: Placement): CommandError | null {
  if (!ROTATIONS.includes(placement.rotation) || !Number.isInteger(placement.x) || !Number.isInteger(placement.y)) return 'out-of-bounds';
  if (world.production[machine.id]?.batch) return 'production-busy';
  if (world.deliveries.some(delivery => delivery.dockId === machine.id)) return 'deliveries-pending';
  // A building that works a deposit only moves onto another deposit of its kind, carrying nothing of the old one.
  if (DEPOSIT_MACHINES[machine.type] && (!depositFor(world, machine.type, placement) || world.production[machine.id])) {
    return depositFor(world, machine.type, placement) ? 'production-busy' : 'no-deposit';
  }
  return checkFootprint(world, placement, machine.id);
}

/** Only a conveyor goes upstairs, once ramps are available. */
function checkElevated(world: World, placement: Pick<Placement, 'type' | 'elevated'>): BuildError | null {
  if (!placement.elevated) return null;
  if (!isConveyor(placement.type)) return 'not-elevatable';
  return machineUnlocked(world, 'ramp-up') ? null : 'locked';
}

/** Deposits of a layout: those of the plot at home; sites abroad have none. */
export function depositsOf(world: Pick<World, 'plot' | 'region'>): readonly Deposit[] {
  return world.region ? [] : PLOTS[world.plot ?? 'workshop'].deposits;
}

/** Deposit of a kind `type` works, anchored at a tile. */
export function depositFor(world: Pick<World, 'plot' | 'region'>, type: MachineType, tile: Tile): Deposit | undefined {
  const deposit = depositAt(world, tile);
  return deposit && DEPOSIT_MACHINES[type]?.includes(deposit.ore) ? deposit : undefined;
}

/** Fields a building takes from its deposit: the ore of an extractor, the purity of every deposit building. */
export function depositFields(world: Pick<World, 'plot' | 'region'>, type: MachineType, tile: Tile): { ore?: OreType; purity?: Purity } {
  const deposit = depositFor(world, type, tile);
  if (!deposit) return {};
  return type === 'extractor' ? { ore: deposit.ore as OreType, purity: deposit.purity } : { purity: deposit.purity };
}

/** Deposit anchored at a tile, where an extractor can stand. */
export function depositAt(world: Pick<World, 'plot' | 'region'>, tile: Tile): Deposit | undefined {
  return depositsOf(world).find(deposit => deposit.x === tile.x && deposit.y === tile.y);
}

export function checkBuild(world: World, placement: Placement): BuildError | null {
  if (!machineUnlocked(world, placement.type)) return 'locked';
  // A building set over ground conveyors replaces them: it is checked as if they were demolished.
  const replaced = conveyorsReplacedBy(world, placement);
  if (replaced.length > 0) {
    const cleared = applyCommand(world, { kind: 'demolish-many', ids: replaced.map(machine => machine.id) });
    return cleared.ok ? checkBuild(cleared.world, placement) : 'occupied';
  }
  if (DEPOSIT_MACHINES[placement.type] && !depositFor(world, placement.type, placement)) return 'no-deposit';
  const elevatedError = checkElevated(world, placement);
  if (elevatedError) return elevatedError;
  if (placement.type === 'headquarters' && world.machines.some(machine => machine.type === 'headquarters')) return 'unique';
  const footprintError = checkFootprint(world, placement);
  if (footprintError) return footprintError;
  if (world.capitalCents < buildCost(placement)) return 'insufficient-funds';
  if (world.nextMachineId >= Number.MAX_SAFE_INTEGER) return 'id-limit';
  return null;
}

/**
 * Ground conveyors a building would replace (v0.29.0): those under its footprint, when it is not itself
 * a conveyor line. They are demolished as usual (refund, units on them lost) before it is built.
 */
export function conveyorsReplacedBy(world: Pick<World, 'machines'>, placement: Placement): Machine[] {
  if (isBelt(placement.type) || placement.elevated) return [];
  const footprint = footprintOf(placement);
  return world.machines.filter(machine => isConveyor(machine.type) && !machine.elevated && footprintsIntersect(footprintOf(machine), footprint));
}

export function demolitionRefund(machine: Machine): number {
  return Math.floor(machine.paidCents * WORKSHOP.demolitionRefundPercent / 100);
}

/** Units held by a machine: inventory, belt, router, finished and in-progress production. */
export function contentsOf(world: World, id: number): Inventory {
  const belt = world.belts[id] ?? [];
  const held = world.routers[id]?.held;
  const production = world.production[id];
  const units = held ? [...belt, held] : belt;
  let contents = units.reduce((inventory, unit) => addItems(inventory, unit.item, 1), world.stocks[id] ?? {});
  if (production) {
    contents = mergeInventories(contents, production.output);
    if (production.batch) contents = addItems(contents, production.batch.item, 1);
  }
  return contents;
}

/**
 * Conveyor already standing where a conveyor line passes. The line takes it over: a conveyor of the same
 * tier turns to follow the line for free; another tier is replaced in place. Either keeps its units.
 */
export function conveyorUnder(world: Pick<World, 'machines'>, tile: Tile, type: LineType, elevated = false): Machine | undefined {
  if (!isConveyor(type)) return undefined;
  return world.machines.find(machine =>
    isConveyor(machine.type) && Boolean(machine.elevated) === elevated && containsTile(footprintOf(machine), tile));
}

/** Price of one tile of a line: a new conveyor, nothing to turn one, or the new tier minus the old one's refund. */
export function lineTileCost(world: Pick<World, 'machines'>, tile: Tile, type: LineType, elevated = false): number {
  const price = buildCost({ type, elevated });
  const under = conveyorUnder(world, tile, type, elevated);
  if (!under) return price;
  return under.type === type ? 0 : Math.max(0, price - demolitionRefund(under));
}

/** Checks a line: contiguous tiles on the map, free or holding a conveyor it takes over, affordable as a whole. */
export function checkLine(world: World, tiles: readonly LineTile[], type: LineType = 'conveyor', elevated = false): BuildError | null {
  if (!machineUnlocked(world, type)) return 'locked';
  const elevatedError = checkElevated(world, { type, elevated });
  if (elevatedError) return elevatedError;
  if (tiles.length === 0 || tiles.length > MAX_LINE_LENGTH) return 'invalid-line';
  const seen = new Set<string>();
  for (const [index, tile] of tiles.entries()) {
    const previous = tiles[index - 1];
    if (previous && Math.abs(previous.x - tile.x) + Math.abs(previous.y - tile.y) !== 1) return 'invalid-line';
    const key = `${tile.x},${tile.y}`;
    if (seen.has(key)) return 'invalid-line';
    seen.add(key);
    const error = checkFootprint(world, { ...tile, type, elevated }, conveyorUnder(world, tile, type, elevated)?.id);
    if (error) return error;
  }
  if (world.capitalCents < lineCost(world, tiles, type, elevated)) return 'insufficient-funds';
  if (world.nextMachineId + tiles.length >= Number.MAX_SAFE_INTEGER) return 'id-limit';
  return null;
}

const AHEAD: readonly Tile[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

function ahead(tile: LineTile, steps = 1): Tile {
  const step = AHEAD[tile.rotation] ?? { x: 0, y: 0 };
  return { x: tile.x + step.x * steps, y: tile.y + step.y * steps };
}

function layerAt(world: Pick<World, 'machines'>, tile: Tile, upper: boolean): Machine | undefined {
  return world.machines.find(machine => containsTile(footprintOf(machine), tile) && layersOf(machine)[upper ? 'upper' : 'ground']);
}

/**
 * Ramps an upper line gets: a ramp up on its first tile when the ground there is free and no upper line
 * leads into it, a ramp down on its last tile when the ground is free and no upper line goes on from it.
 */
export function lineRamps(world: World, tiles: readonly LineTile[]): { readonly up: boolean; readonly down: boolean } {
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  if (!first || !last || tiles.length < 2 || !machineUnlocked(world, 'ramp-up') || !machineUnlocked(world, 'ramp-down')) return { up: false, down: false };
  const behind = { ...first, rotation: ((first.rotation + 2) % 4) as Rotation };
  return {
    up: !layerAt(world, first, false) && !layerAt(world, ahead(behind), true),
    down: !layerAt(world, last, false) && !layerAt(world, ahead(last), true),
  };
}

/** The commands an upper line with ramps comes down to: the ramps, then the upper conveyors between them. */
function rampedLine(world: World, command: Extract<Command, { kind: 'build-line' }>): Command[] {
  const { up, down } = lineRamps(world, command.tiles);
  const first = command.tiles[0]!;
  const last = command.tiles[command.tiles.length - 1]!;
  const middle = command.tiles.slice(up ? 1 : 0, down ? -1 : undefined);
  return [
    ...up ? [{ kind: 'build', type: 'ramp-up', x: first.x, y: first.y, rotation: first.rotation } as const] : [],
    ...middle.length > 0 ? [{ kind: 'build-line', tiles: middle, type: command.type, elevated: true } as const] : [],
    ...down ? [{ kind: 'build', type: 'ramp-down', x: last.x, y: last.y, rotation: last.rotation } as const] : [],
  ];
}

/** Price of an upper line with its automatic ramps. */
export function rampedLineCost(world: World, tiles: readonly LineTile[], type: LineType = 'conveyor'): number {
  const { up, down } = lineRamps(world, tiles);
  const middle = tiles.slice(up ? 1 : 0, down ? -1 : undefined);
  return lineCost(world, middle, type, true) + (up ? buildCost({ type: 'ramp-up' }) : 0) + (down ? buildCost({ type: 'ramp-down' }) : 0);
}

export function lineCost(world: Pick<World, 'machines'>, tiles: readonly Tile[], type: LineType = 'conveyor', elevated = false): number {
  return tiles.reduce((total, tile) => total + lineTileCost(world, tile, type, elevated), 0);
}

/** Tiles of a paint stroke whose floor changes, in stroke order, without repeats. */
export function floorChanges(world: World, tiles: readonly Tile[], floor: FloorType): Tile[] {
  const seen = new Set<number>();
  return tiles.filter(tile => {
    const index = tile.y * world.columns + tile.x;
    if (seen.has(index)) return false;
    seen.add(index);
    return (world.floors[index] ?? 'concrete') !== floor;
  });
}

export function floorCost(world: World, tiles: readonly Tile[], floor: FloorType): number {
  return floorChanges(world, tiles, floor).length * FLOOR_COST_CENTS[floor];
}

/** Level a machine reaches with its next upgrade, if any. */
export function nextLevel(machine: Machine): UpgradeLevel | null {
  const next = (machine.level ?? 1) + 1;
  return UPGRADE_COSTS[machine.type]?.[next as UpgradeLevel] === undefined ? null : next as UpgradeLevel;
}

export function repairCost(machine: Machine): number {
  return Math.ceil(machine.paidCents * WEAR.repairPercent / 100);
}

/** Cable tiles a stroke adds (laying) or removes, in stroke order, without repeats. */
export function cableChanges(world: World, tiles: readonly Tile[], laying: boolean): number[] {
  const changed: number[] = [];
  for (const tile of tiles) {
    const index = tile.y * world.columns + tile.x;
    if (!changed.includes(index) && world.cables.includes(index) !== laying) changed.push(index);
  }
  return changed;
}

export function cableCost(world: World, tiles: readonly Tile[]): number {
  return cableChanges(world, tiles, true).length * POWER.cableCostCents;
}

export function checkCables(world: World, tiles: readonly Tile[], laying = true): BuildError | null {
  if (tiles.length === 0 || tiles.length > MAX_LINE_LENGTH) return 'invalid-line';
  if (tiles.some(tile => !Number.isInteger(tile.x) || !Number.isInteger(tile.y) || !fitsMap(world, { ...tile, width: 1, height: 1 }))) {
    return 'out-of-bounds';
  }
  if (!laying) return null;
  if (tiles.some(tile => !ownsTile(world, tile))) return 'not-owned';
  if (world.capitalCents < cableCost(world, tiles)) return 'insufficient-funds';
  return null;
}

/** Pipe tiles a stroke adds (laying) or removes, in stroke order, without repeats. */
export function pipeChanges(world: World, tiles: readonly Tile[], laying: boolean): number[] {
  const pipes = world.pipes ?? [];
  const changed: number[] = [];
  for (const tile of tiles) {
    const index = tile.y * world.columns + tile.x;
    if (!changed.includes(index) && pipes.includes(index) !== laying) changed.push(index);
  }
  return changed;
}

export function pipeCost(world: World, tiles: readonly Tile[]): number {
  return pipeChanges(world, tiles, true).length * PIPES.costCents;
}

/** Pipes are laid like cables: on owned land, once pipes are unlocked. */
export function checkPipes(world: World, tiles: readonly Tile[], laying = true): BuildError | null {
  if (laying && !pipesUnlocked(world)) return 'locked';
  const reason = checkCables(world, tiles, false);
  if (reason) return reason;
  if (!laying) return null;
  if (tiles.some(tile => !ownsTile(world, tile))) return 'not-owned';
  return world.capitalCents < pipeCost(world, tiles) ? 'insufficient-funds' : null;
}

/** Pipes come with the first fluid building that can be built. */
export function pipesUnlocked(world: Pick<World, 'progress' | 'research'>): boolean {
  return (['water-pump', 'oil-pump', 'well-extractor', 'fluid-tank'] as const).some(type => machineUnlocked(world, type));
}

/** Buying land opens at a milestone in progression; the parcel must be next to the owned land. */
export function landUnlocked(progress: Progress): boolean {
  return progress.sandbox || progress.career !== undefined || progress.completed.includes(LAND.requiredFrom);
}

export function checkParcel(world: World, parcel: number): CommandError | null {
  if (!landUnlocked(world.progress)) return 'locked';
  if (!parcelForSale(world, parcel)) return 'parcel-unavailable';
  if (world.capitalCents < parcelPrice(world)) return 'insufficient-funds';
  return null;
}

export function checkFloor(world: World, tiles: readonly Tile[], floor: FloorType): BuildError | null {
  if (!FLOOR_TYPES.includes(floor)) return 'invalid-line';
  if (!machineUnlocked(world, 'wall')) return 'locked';
  if (tiles.length === 0 || tiles.length > MAX_LINE_LENGTH) return 'invalid-line';
  if (tiles.some(tile => !Number.isInteger(tile.x) || !Number.isInteger(tile.y) || !fitsMap(world, { ...tile, width: 1, height: 1 }))) {
    return 'out-of-bounds';
  }
  if (tiles.some(tile => !ownsTile(world, tile))) return 'not-owned';
  if (world.capitalCents < floorCost(world, tiles, floor)) return 'insufficient-funds';
  return null;
}

/** Price of a lot; 0 for items that cannot be bought. */
/** Volume discount in percent for a line of `lots` lots of one component. */
export function volumeDiscount(lots: number): number {
  return PURCHASE.volumeDiscounts.find(discount => lots >= discount.lots)?.percent ?? 0;
}

/** Price of a shop line, supplier rate and volume discount included, rounded down to the cent. */
/** Price of a shop line; `regionPercent` is the local price of materials at a site abroad. */
/** `scarce`: parts hit by a shortage, sold at `MARKETING.events.shortage.pricePercent`. */
export function purchaseLineCost({ item, supplier, lots }: PurchaseLine, regionPercent = 100, scarce: readonly ItemType[] = []): number {
  const percent = SUPPLIERS[supplier].pricePercent * (100 - volumeDiscount(lots)) * regionPercent;
  const shortage = scarce.includes(item) ? MARKETING.events.shortage.pricePercent : 100;
  return Math.floor((ITEMS[item].unitCostCents ?? 0) * PURCHASE.lotSize * lots * percent * shortage / 100_000_000);
}

export function purchaseCost(lines: readonly PurchaseLine[], regionPercent = 100, scarce: readonly ItemType[] = []): number {
  return lines.reduce((total, line) => total + purchaseLineCost(line, regionPercent, scarce), 0);
}

export function orderCost(item: ItemType, supplier: SupplierId = 'express', regionPercent = 100, scarce: readonly ItemType[] = []): number {
  return purchaseLineCost({ item, supplier, lots: 1 }, regionPercent, scarce);
}

/** Parts the shop sells dearer during a shortage (career events). */
export function scarceItems(world: Pick<World, 'progress' | 'tick'>): ItemType[] {
  const career = world.progress.career;
  return career ? activeEvents(career.competition, world.tick).flatMap(event => event.kind === 'shortage' && event.item ? [event.item] : []) : [];
}

/** Delivery time of a supplier; a strike makes the slow suppliers twice as slow. */
export function leadTicksOf(
  world: Pick<World, 'progress' | 'tick'> & Partial<Pick<World, 'plot' | 'region'>>, supplier: SupplierId, dock?: Pick<Machine, 'level'>,
): number {
  const career = world.progress.career;
  const strike = career && activeEvents(career.competition, world.tick).some(event => event.kind === 'strike');
  // A plot by the highway gets slow deliveries sooner.
  const highway = !('region' in world && world.region) && PLOTS[('plot' in world ? world.plot : undefined) ?? 'workshop'].traits.includes('highway');
  const lead = SUPPLIERS[supplier].leadTicks * (strike ? MARKETING.events.strike.leadFactor : 1);
  const road = highway ? Math.ceil(lead * PLOT_EFFECTS.highwayLeadPercent / 100) : lead;
  // An upgraded receiving dock unloads slow deliveries first.
  return Math.ceil(road * (100 - RECEIVING_LEVELS[dock?.level ?? 1].leadSavedPercent) / 100);
}

/** Units a receiving dock can still accept: capacity minus its stock and the lots it awaits. */
export function dockSpace(world: World, id: number): number {
  const reserved = world.deliveries.filter(delivery => delivery.dockId === id).length * PURCHASE.lotSize;
  const dock = world.machines.find(machine => machine.id === id);
  const capacity = dock ? holdCapacity(world.progress, world.research, dock) : capacityOf(world.progress, world.research, 'receiving');
  return capacity - inventoryTotal(world.stocks[id] ?? {}) - reserved;
}

/** Validates a whole shop order for one dock: every line or none is bought. */
export function checkPurchase(world: World, id: number, lines: readonly PurchaseLine[]): CommandError | null {
  const dock = world.machines.find(machine => machine.id === id);
  if (!dock) return 'missing-machine';
  if (dock.type !== 'receiving') return 'not-a-dock';
  if (lines.length === 0) return 'empty-order';
  const orderable = orderableItems(world.progress, world.research);
  let lots = 0;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.lots) || line.lots < 1 || line.lots > PURCHASE.maxLots ||
      !(line.item in ITEMS) || !(line.supplier in SUPPLIERS)) return 'invalid-order';
    if (!orderable.has(line.item)) return 'locked';
    lots += line.lots;
  }
  if (world.capitalCents < purchaseCost(lines, regionalMaterialPercent(world), scarceItems(world))) return 'insufficient-funds';
  if (lots * PURCHASE.lotSize > dockSpace(world, id)) return 'dock-full';
  return null;
}

export function checkOrder(world: World, id: number, item: ItemType, supplier: SupplierId = 'express'): CommandError | null {
  return checkPurchase(world, id, [{ item, supplier, lots: 1 }]);
}

/** A model switch keeps the existing stock and cannot change a running or finished batch. */
export function checkProductModel(world: World, machine: Machine, model: ProductModel): ModelError | null {
  if (model === 'custom' && !world.design) return 'design-required';
  const recipe = recipeOf(machine.type, model, world.design, eraOf(world.progress), chipsOf(world.progress));
  if (!recipe) return 'not-a-producer';
  if (!modelUnlocked(world.progress, model)) return 'locked';
  if ((machine.model ?? 'office') === model) return null;
  if (world.production[machine.id]) return 'production-busy';
  if (!fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) return 'incompatible-inputs';
  return null;
}

/**
 * Smart splitter rules: three outputs, a known mode each; listed items only with `items`, one to
 * `SMART_ITEMS_PER_OUTPUT` distinct items, and an item listed on one output only.
 */
export function validSmartRules(rules: readonly SmartRule[]): boolean {
  if (rules.length !== 3) return false;
  const listed = new Set<ItemType>();
  return rules.every(rule => {
    if (!SMART_MODES.includes(rule.mode)) return false;
    if (rule.mode !== 'items') return rule.items === undefined;
    const items = rule.items ?? [];
    if (items.length < 1 || items.length > SMART_ITEMS_PER_OUTPUT) return false;
    return items.every(item => {
      if (!ITEM_TYPES.includes(item) || listed.has(item)) return false;
      listed.add(item);
      return true;
    });
  });
}

/** Output ports a building has at its level, in the order of its definition. */
export function dockOutputs(machine: Pick<Machine, 'type' | 'level'>): number {
  return MACHINES[machine.type].ports.filter(port => port.kind === 'output' && (port.level ?? 1) <= (machine.level ?? 1)).length;
}

/** Buildings that take back units removed from a machine, first one with room in id order. */
const RECOVERY_STORES: readonly MachineType[] = ['receiving', 'storage', 'warehouse'];

/** Money paid back for `count` bought units, or null for an item the shop does not sell. */
export function buybackValue(item: ItemType, count: number): number | null {
  const price = ITEMS[item].unitCostCents;
  return price === null ? null : Math.floor(price * count * BUYBACK_PERCENT / 100);
}

/** Money paid back so far for units sold back. */
export function refundedCents(ledger: Ledger): number {
  return (Object.entries(ledger.refunded ?? {}) as [ItemType, number][]).reduce((total, [item, count]) => total + (buybackValue(item, count) ?? 0), 0);
}

function replaceMachine(world: World, machine: Machine): World {
  return { ...world, machines: world.machines.map(candidate => candidate.id === machine.id ? machine : candidate) };
}

function withoutKey<T>(record: Readonly<Record<string, T>>, key: number): Readonly<Record<string, T>> {
  if (!(key in record)) return record;
  const copy = { ...record };
  delete copy[key];
  return copy;
}

/**
 * Price the customer pays per unit: the catalogue price, raised by salespeople and, in a career,
 * lowered for PCs of an era behind the latest one on sale.
 */
export function contractPrice(world: World, catalogueCents: number, model: ProductModel = 'office'): number {
  const career = world.progress.career;
  const percent = career ? obsolescence(erasBehind(career)) : 100;
  // Rivals move the price of PC contracts in a career.
  const index = career && model !== 'custom'
    ? Math.round(career.competition.prices[marketOfModel(model)] * reputationPercent(career.competition.reputation) / 100)
    : 100;
  return Math.ceil(catalogueCents * (100 + salesBonusPercent(world)) * percent * index / 1_000_000);
}

function withCareer(world: World, career: CareerState, capitalCents = world.capitalCents): World {
  return { ...world, capitalCents, progress: { ...world.progress, career } };
}

/** Career commands: the specialty, loans, licences and eras. */
type CareerCommand = Extract<Command, {
  kind: 'choose-specialty' | 'take-loan' | 'repay-loan' | 'buy-tech' | 'adopt-era' | 'buy-factory' | 'set-subsidiary' | 'set-house-chips' |
    'launch-campaign';
}>;

/** A campaign needs a career, a market without one running and its price in hand. */
export function checkCampaign(world: World, market: MarketId, size: CampaignSize): CommandError | null {
  const career = world.progress.career;
  if (!career) return 'not-career';
  if (!MARKET_IDS.includes(market) || !CAMPAIGN_SIZES.includes(size)) return 'invalid-order';
  if (activeCampaign(career.competition, market, world.tick)) return 'campaign-running';
  return world.capitalCents < campaignCost(market, size) ? 'insufficient-funds' : null;
}

/** Settings of a factory abroad chosen by the player. */
export type SubsidiarySettings = Pick<Subsidiary, 'product' | 'destination' | 'mode' | 'dockId'>;

/**
 * A route sends a shipping dock's goods to a receiving dock of another site. It can be removed
 * once the dock has sent everything it gathered.
 */
export function checkRoute(world: World, from: Place, id: number, route: Route | null): CommandError | null {
  if (world.region) return 'region-unavailable';
  const source = layoutAt(world, from);
  if (!source) return 'region-unavailable';
  const dock = source.machines.find(machine => machine.id === id);
  if (!dock) return 'missing-machine';
  if (dock.type !== 'shipping') return 'not-a-dock';
  if (!route) return inventoryTotal(source.stocks[id] ?? {}) > 0 ? 'deliveries-pending' : null;
  if (!validRoute(route) || route.to === from) return 'invalid-order';
  const target = layoutAt(world, route.to);
  if (!target) return 'region-unavailable';
  if (!target.machines.some(machine => machine.id === route.dockId && machine.type === 'receiving')) return 'not-a-dock';
  return null;
}

/** Chips a list allows: known, each once, in `HOUSE_CHIPS` order. */
export function validHouseChips(chips: readonly HouseChip[]): boolean {
  return chips.every((chip, index) => HOUSE_CHIPS.includes(chip) &&
    (index === 0 || HOUSE_CHIPS.indexOf(chip) > HOUSE_CHIPS.indexOf(chips[index - 1] as HouseChip)));
}

/**
 * Own chips need the semiconductor and computer licences. As for a model change, the stock waiting at
 * every assembler must suit the new parts.
 */
export function checkHouseChips(world: World, chips: readonly HouseChip[]): CommandError | null {
  const career = world.progress.career;
  if (!career) return 'not-career';
  if (!validHouseChips(chips)) return 'invalid-order';
  if (chips.length > 0 && !(career.technologies.includes('semiconductors') && career.technologies.includes('computers'))) return 'locked';
  for (const machine of world.machines) {
    const recipe = machine.type === 'assembler' && recipeOf(machine.type, machine.model, world.design, career.era, chips);
    if (recipe && !fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) return 'incompatible-inputs';
  }
  return null;
}

/** A factory can be bought with the licence, in an open region, once per region. */
export function checkFactory(world: World, region: RegionId): CommandError | null {
  const career = world.progress.career;
  if (!career) return 'not-career';
  if (!career.technologies.includes('global') || !regionOpen(region, career.startYear, world.tick) ||
    career.abroad.subsidiaries.some(subsidiary => subsidiary.region === region)) return 'region-unavailable';
  if (world.capitalCents < REGIONS[region].factoryCostCents) return 'insufficient-funds';
  return null;
}

export function checkSubsidiary(world: World, region: RegionId, settings: SubsidiarySettings): CommandError | null {
  const career = world.progress.career;
  if (!career) return 'not-career';
  if (!career.abroad.subsidiaries.some(subsidiary => subsidiary.region === region)) return 'region-unavailable';
  if (!validSubsidiarySettings(settings)) return 'subsidiary-invalid';
  if (settings.product === 'pc-office-packaged' && !career.technologies.includes('computers')) return 'locked';
  if (settings.dockId !== null && !world.machines.some(machine => machine.id === settings.dockId && machine.type === 'receiving')) {
    return 'not-a-dock';
  }
  return null;
}

/**
 * Moving the assembly lines to a later era: the stock waiting at every assembler must suit the new
 * parts, as for a model change. Testers and packagers keep their recipes.
 */
export function checkEra(world: World, era: EraId): CommandError | null {
  const career = world.progress.career;
  if (!career) return 'not-career';
  if (!eraAdoptable(career, era)) return 'era-unavailable';
  if (world.capitalCents < retoolCost(career, era)) return 'insufficient-funds';
  for (const machine of world.machines) {
    const recipe = machine.type === 'assembler' && recipeOf(machine.type, machine.model, world.design, era);
    if (recipe && !fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) return 'incompatible-inputs';
  }
  return null;
}

function applyCareer(world: World, command: CareerCommand): CommandResult {
  const career = world.progress.career;
  if (command.kind === 'launch-campaign') {
    const error = checkCampaign(world, command.market, command.size);
    if (error || !career) return { ok: false, reason: error ?? 'not-career' };
    const cost = campaignCost(command.market, command.size);
    const { competition } = career;
    const campaign = { market: command.market, size: command.size, endsTick: world.tick + MARKETING.campaignMonths * CALENDAR.monthTicks };
    return {
      ok: true, machine: null,
      world: withCareer(world, {
        ...career,
        competition: {
          ...competition,
          campaigns: [...competition.campaigns.filter(running => running.endsTick > world.tick), campaign],
          marketingSpentCents: competition.marketingSpentCents + cost,
        },
      }, world.capitalCents - cost),
    };
  }
  if (command.kind === 'set-house-chips') {
    const error = checkHouseChips(world, command.chips);
    if (error || !career) return { ok: false, reason: error ?? 'not-career' };
    return { ok: true, machine: null, world: withCareer(world, { ...career, houseChips: [...command.chips] }) };
  }
  if (command.kind === 'buy-factory') {
    const error = checkFactory(world, command.region);
    if (error || !career) return { ok: false, reason: error ?? 'not-career' };
    const cost = REGIONS[command.region].factoryCostCents;
    const subsidiary: Subsidiary = {
      region: command.region, product: null, destination: 'local', mode: 'surface', dockId: null,
      nextRun: world.tick + CALENDAR.monthTicks, idle: false,
    };
    const abroad = { ...career.abroad, subsidiaries: [...career.abroad.subsidiaries, subsidiary], spentCents: career.abroad.spentCents + cost };
    // The factory comes with its own land to build on.
    const bought = withCareer(world, { ...career, abroad }, world.capitalCents - cost);
    return { ok: true, machine: null, world: { ...bought, sites: [...world.sites, createSite(command.region)] } };
  }
  if (command.kind === 'set-subsidiary') {
    const settings: SubsidiarySettings = { product: command.product, destination: command.destination, mode: command.mode, dockId: command.dockId };
    const error = checkSubsidiary(world, command.region, settings);
    if (error || !career) return { ok: false, reason: error ?? 'not-career' };
    const subsidiaries = career.abroad.subsidiaries.map(subsidiary => subsidiary.region === command.region ? { ...subsidiary, ...settings } : subsidiary);
    return { ok: true, machine: null, world: withCareer(world, { ...career, abroad: { ...career.abroad, subsidiaries } }) };
  }
  if (command.kind === 'adopt-era') {
    const error = checkEra(world, command.era);
    if (error || !career) return { ok: false, reason: error ?? 'not-career' };
    const cost = retoolCost(career, command.era);
    return {
      ok: true, machine: null,
      world: withCareer(world, { ...career, era: command.era, retoolCents: career.retoolCents + cost }, world.capitalCents - cost),
    };
  }
  if (command.kind === 'choose-specialty') {
    if (!career) return { ok: false, reason: 'not-career' };
    if (career.specialty !== null || !SPECIALTIES.includes(command.specialty)) return { ok: false, reason: 'specialty-chosen' };
    return { ok: true, machine: null, world: withCareer(world, { ...career, specialty: command.specialty, technologies: [command.specialty] }) };
  }
  if (command.kind === 'take-loan') {
    if (!career) return { ok: false, reason: 'not-career' };
    if (!loanAvailable(career, command.offer)) return { ok: false, reason: 'loan-unavailable' };
    const offer = LOANS[command.offer];
    return {
      ok: true, machine: null,
      world: withCareer(world, {
        ...career,
        loans: [...career.loans, { offer: command.offer, remaining: offer.months }],
        borrowedCents: career.borrowedCents + offer.principalCents,
      }, world.capitalCents + offer.principalCents),
    };
  }
  if (command.kind === 'repay-loan') {
    if (!career) return { ok: false, reason: 'not-career' };
    const loan = career.loans.find(candidate => candidate.offer === command.offer);
    if (!loan) return { ok: false, reason: 'loan-unavailable' };
    const cost = payoff(loan);
    if (world.capitalCents < cost) return { ok: false, reason: 'insufficient-funds' };
    return {
      ok: true, machine: null,
      world: withCareer(world, {
        ...career, loans: career.loans.filter(candidate => candidate !== loan), repaidCents: career.repaidCents + cost,
      }, world.capitalCents - cost),
    };
  }
  {
    if (!career) return { ok: false, reason: 'not-career' };
    if (!techAvailable(career, command.tech)) return { ok: false, reason: 'tech-unavailable' };
    const cost = TECHNOLOGIES[command.tech].costCents;
    if (world.capitalCents < cost) return { ok: false, reason: 'insufficient-funds' };
    return {
      ok: true, machine: null,
      world: withCareer(world, { ...career, technologies: [...career.technologies, command.tech] }, world.capitalCents - cost),
    };
  }
}

export function applyCommand(world: World, command: Command): CommandResult {
  // A bankrupt company is frozen: the game is over.
  if (world.progress.career?.bankrupt) return { ok: false, reason: 'bankrupt' };
  if (command.kind === 'set-route') {
    const error = checkRoute(world, command.from, command.id, command.route);
    if (error) return { ok: false, reason: error };
    const update = (machines: readonly Machine[]) => machines.map(machine => {
      if (machine.id !== command.id) return machine;
      if (command.route) {
        // A routed dock no longer fills a contract.
        const routed: Machine = { ...machine, route: command.route };
        delete (routed as { contract?: ContractAssignment }).contract;
        return routed;
      }
      const rest: Machine = { ...machine };
      delete (rest as { route?: Route }).route;
      return rest;
    });
    const updated = command.from === 'home'
      ? { ...world, machines: update(world.machines) }
      : { ...world, sites: world.sites.map(site => site.region === command.from ? { ...site, machines: update(site.machines) } : site) };
    return { ok: true, machine: null, world: updated };
  }
  if (command.kind === 'at-site') {
    // A site command runs on the view of the site, then the site takes the new layout.
    if (world.region || !siteOf(world, command.region)) return { ok: false, reason: 'region-unavailable' };
    const inner = command.command;
    if (!(SITE_COMMAND_KINDS as readonly string[]).includes(inner.kind)) return { ok: false, reason: 'locked' };
    if (inner.kind === 'build' && HOME_ONLY_MACHINES.includes(inner.type)) return { ok: false, reason: 'locked' };
    const result = applyCommand(siteView(world, command.region), inner);
    return result.ok ? { ok: true, machine: result.machine, world: withSite(world, result.world) } : result;
  }
  if (command.kind === 'choose-specialty' || command.kind === 'take-loan' || command.kind === 'repay-loan' || command.kind === 'buy-tech' ||
    command.kind === 'adopt-era' || command.kind === 'buy-factory' || command.kind === 'set-subsidiary' || command.kind === 'set-house-chips' ||
    command.kind === 'launch-campaign') {
    return applyCareer(world, command);
  }
  if (command.kind === 'publish-design') {
    if (!modelUnlocked(world.progress, 'custom')) return { ok: false, reason: 'locked' };
    const parsed = pcDesignSchema.safeParse(command.spec);
    if (!parsed.success) return { ok: false, reason: 'design-invalid' };
    const power = designPower(parsed.data);
    if (power.required > power.available) return { ok: false, reason: 'design-power' };
    const requirements = designParts(parsed.data);
    const orderable = orderableItems(world.progress, world.research);
    if (ITEM_TYPES.some(item => requirements[item] && !orderable.has(item))) return { ok: false, reason: 'locked' };
    if (world.sales.active?.terms.model === 'custom' || world.machines.some(machine => {
      const contents = contentsOf(world, machine.id);
      return CUSTOM_ITEMS.some(item => contents[item]);
    })) return { ok: false, reason: 'design-in-use' };
    const revision = (world.design?.revision ?? 0) + 1;
    if (!Number.isSafeInteger(revision)) return { ok: false, reason: 'id-limit' };
    const design = { revision, spec: parsed.data };
    for (const machine of world.machines) {
      if (machine.model !== 'custom') continue;
      const recipe = recipeOf(machine.type, machine.model, design);
      if (recipe && !fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) {
        return { ok: false, reason: 'incompatible-inputs' };
      }
    }
    return { ok: true, world: { ...world, design }, machine: null };
  }

  if (command.kind === 'start-sale') {
    if (world.sales.active) return { ok: false, reason: 'sale-in-progress' };
    if (!modelUnlocked(world.progress, command.model)) return { ok: false, reason: 'locked' };
    if (!world.machines.some(machine => machine.type === 'shipping')) return { ok: false, reason: 'no-shipping-dock' };
    const offer = saleOffer(command.model, world.design, eraOf(world.progress), chipsOf(world.progress));
    if (!offer) return { ok: false, reason: 'design-required' };
    const terms = { ...offer, unitPriceCents: contractPrice(world, offer.unitPriceCents, command.model) };
    // A career customer expects the units within a month; reputation follows.
    const dueTick = world.progress.career ? { dueTick: world.tick + MARKETING.contractTicks } : {};
    const sales = { ...world.sales, active: { terms, delivered: 0, ...dueTick } };
    return { ok: true, world: { ...world, sales }, machine: null };
  }

  if (command.kind === 'cancel-sale') {
    if ((world.sales.active?.delivered ?? 0) > 0) return { ok: false, reason: 'sale-already-shipped' };
    return { ok: true, world: { ...world, sales: { ...world.sales, active: null } }, machine: null };
  }

  if (command.kind === 'hire') {
    const { staff } = world;
    const candidate = staff.candidates.find(person => person.id === command.candidate);
    if (!candidate) return { ok: false, reason: 'missing-candidate' };
    if (!roleUnlocked(world, candidate.role, machineUnlocked(world, 'lab'))) return { ok: false, reason: 'locked' };
    if (staff.employees.length >= STAFF.maxEmployees) return { ok: false, reason: 'staff-full' };
    if (!Number.isSafeInteger(staff.nextEmployeeId + 1)) return { ok: false, reason: 'id-limit' };
    const employee: Employee = {
      id: staff.nextEmployeeId, name: candidate.name, role: candidate.role, skill: candidate.skill, salaryCents: candidate.salaryCents,
      morale: STAFF.morale.initial, machineId: null,
    };
    return {
      ok: true, machine: null,
      world: {
        ...world,
        staff: {
          ...staff,
          employees: [...staff.employees, employee],
          candidates: staff.candidates.filter(person => person !== candidate),
          nextEmployeeId: staff.nextEmployeeId + 1,
        },
      },
    };
  }

  if (command.kind === 'fire') {
    const { staff } = world;
    const employee = staff.employees.find(person => person.id === command.employee);
    if (!employee) return { ok: false, reason: 'missing-employee' };
    const cost = severance(employee);
    if (world.capitalCents < cost) return { ok: false, reason: 'insufficient-funds' };
    return {
      ok: true, machine: null,
      world: {
        ...world,
        capitalCents: world.capitalCents - cost,
        staff: { ...staff, employees: staff.employees.filter(person => person !== employee), paidCents: staff.paidCents + cost },
      },
    };
  }

  if (command.kind === 'assign') {
    const { staff } = world;
    const employee = staff.employees.find(person => person.id === command.employee);
    if (!employee) return { ok: false, reason: 'missing-employee' };
    if (command.machine !== null) {
      // Employees can work at any site of the company.
      const target = allMachines(world).find(candidate => candidate.id === command.machine);
      if (!target) return { ok: false, reason: 'missing-machine' };
      if (!postAccepts(employee.role, target.type)) return { ok: false, reason: 'not-staffed' };
    }
    // The previous operator of the target machine, if any, becomes free.
    const employees = staff.employees.map(person => {
      if (person === employee) return { ...person, machineId: command.machine };
      return command.machine !== null && person.machineId === command.machine ? { ...person, machineId: null } : person;
    });
    return { ok: true, machine: null, world: { ...world, staff: { ...staff, employees } } };
  }

  if (command.kind === 'accept-contract') {
    const { contracts } = world;
    const offer = contracts.offers.find(candidate => candidate.id === command.offer);
    if (!offer || contracts.active.length >= CONTRACTS.maxActive) return { ok: false, reason: 'contract-unavailable' };
    const contract: Contract = {
      id: offer.id, item: offer.item, units: offer.units, delivered: 0, rewardCents: offer.rewardCents,
      dueTick: world.tick + offer.months * CONTRACTS.refreshTicks,
    };
    return {
      ok: true, machine: null,
      world: { ...world, contracts: { ...contracts, offers: contracts.offers.filter(candidate => candidate !== offer), active: [...contracts.active, contract] } },
    };
  }

  if (command.kind === 'abandon-contract') {
    const { contracts } = world;
    const contract = contracts.active.find(candidate => candidate.id === command.contract);
    if (!contract) return { ok: false, reason: 'contract-unavailable' };
    const penalty = abandonPenalty(contract);
    if (world.capitalCents < penalty) return { ok: false, reason: 'insufficient-funds' };
    return {
      ok: true, machine: null,
      world: {
        ...world, capitalCents: world.capitalCents - penalty,
        contracts: { ...contracts, active: contracts.active.filter(candidate => candidate !== contract), penaltyCents: contracts.penaltyCents + penalty },
      },
    };
  }

  if (command.kind === 'choose-alternate') {
    const { research } = world;
    if (!research.offer.includes(command.machine)) return { ok: false, reason: 'not-offered' };
    return { ok: true, machine: null, world: { ...world, research: { ...research, alternates: [...research.alternates, command.machine], offer: [] } } };
  }

  if (command.kind === 'select-research') {
    if (command.research !== null && !researchAvailable(world.progress, world.research, command.research)) {
      return { ok: false, reason: 'research-unavailable' };
    }
    return { ok: true, world: { ...world, research: { ...world.research, active: command.research } }, machine: null };
  }

  if (command.kind === 'upgrade') {
    const machine = world.machines.find(candidate => candidate.id === command.id);
    if (!machine) return { ok: false, reason: 'missing-machine' };
    const level = nextLevel(machine);
    const cost = level === null ? undefined : upgradeCost(world, machine, level);
    if (level === null || cost === undefined || !upgradeUnlocked(world.progress, world.research, machine.type, level)) {
      return { ok: false, reason: 'not-upgradable' };
    }
    if (world.capitalCents < cost) return { ok: false, reason: 'insufficient-funds' };
    const upgraded: Machine = { ...machine, level, paidCents: machine.paidCents + cost };
    return {
      ok: true,
      world: {
        ...world,
        capitalCents: world.capitalCents - cost,
        machines: world.machines.map(candidate => candidate.id === machine.id ? upgraded : candidate),
      },
      machine: upgraded,
    };
  }

  if (command.kind === 'select-milestone') {
    if (command.milestone !== null && !milestoneAvailable(world.progress, command.milestone)) {
      return { ok: false, reason: 'milestone-unavailable' };
    }
    return { ok: true, world: { ...world, progress: { ...world.progress, active: command.milestone } }, machine: null };
  }

  if (command.kind === 'brand') {
    if (!validCompany(command.company)) return { ok: false, reason: 'invalid-order' };
    return { ok: true, machine: null, world: { ...world, company: { color: command.company.color, emblem: command.company.emblem } } };
  }

  if (command.kind === 'lay-cable' || command.kind === 'remove-cable') {
    const laying = command.kind === 'lay-cable';
    const reason = checkCables(world, command.tiles, laying);
    if (reason) return { ok: false, reason };
    const changed = cableChanges(world, command.tiles, laying);
    if (changed.length === 0) return { ok: true, world, machine: null };
    const cables = laying
      ? [...world.cables, ...changed].sort((a, b) => a - b)
      : world.cables.filter(tile => !changed.includes(tile));
    return {
      ok: true, machine: null,
      world: { ...world, cables, capitalCents: world.capitalCents - (laying ? changed.length * POWER.cableCostCents : 0) },
    };
  }

  if (command.kind === 'lay-pipe' || command.kind === 'remove-pipe') {
    const laying = command.kind === 'lay-pipe';
    const reason = checkPipes(world, command.tiles, laying);
    if (reason) return { ok: false, reason };
    const changed = pipeChanges(world, command.tiles, laying);
    if (changed.length === 0) return { ok: true, world, machine: null };
    const pipes = laying
      ? [...world.pipes ?? [], ...changed].sort((a, b) => a - b)
      : (world.pipes ?? []).filter(tile => !changed.includes(tile));
    const next: World = { ...world, pipes, capitalCents: world.capitalCents - (laying ? changed.length * PIPES.costCents : 0) };
    if (pipes.length === 0) delete (next as { pipes?: readonly number[] }).pipes;
    return { ok: true, machine: null, world: next };
  }

  if (command.kind === 'repair') {
    const machine = world.machines.find(candidate => candidate.id === command.id);
    if (!machine) return { ok: false, reason: 'missing-machine' };
    if (!world.wear[machine.id]) return { ok: false, reason: 'not-worn' };
    const cost = repairCost(machine);
    if (world.capitalCents < cost) return { ok: false, reason: 'insufficient-funds' };
    const wear = { ...world.wear };
    delete wear[machine.id];
    return {
      ok: true, machine,
      world: {
        ...world, wear, capitalCents: world.capitalCents - cost,
        utilities: { ...world.utilities, spentCents: world.utilities.spentCents + cost },
      },
    };
  }

  if (command.kind === 'buy-parcel') {
    const reason = checkParcel(world, command.parcel);
    if (reason) return { ok: false, reason };
    return {
      ok: true, machine: null,
      world: {
        ...world,
        capitalCents: world.capitalCents - parcelPrice(world),
        parcels: [...world.parcels, command.parcel].sort((a, b) => a - b),
      },
    };
  }

  if (command.kind === 'paint-floor') {
    const reason = checkFloor(world, command.tiles, command.floor);
    if (reason) return { ok: false, reason };
    const changed = floorChanges(world, command.tiles, command.floor);
    if (changed.length === 0) return { ok: true, world, machine: null };
    const floors: Record<string, Exclude<FloorType, 'concrete'>> = { ...world.floors };
    for (const tile of changed) {
      const index = tile.y * world.columns + tile.x;
      if (command.floor === 'concrete') delete floors[index];
      else floors[index] = command.floor;
    }
    return {
      ok: true, machine: null,
      world: { ...world, floors, capitalCents: world.capitalCents - changed.length * FLOOR_COST_CENTS[command.floor] },
    };
  }

  if (command.kind === 'build-line' && command.ramps && command.elevated) {
    // The ramps and the upper line are built together, or nothing is.
    let current = world;
    let machine: Machine | null = null;
    for (const part of rampedLine(world, command)) {
      const result = applyCommand(current, part);
      if (!result.ok) return result;
      current = result.world;
      machine = result.machine;
    }
    return { ok: true, world: current, machine };
  }

  if (command.kind === 'build-line') {
    const type = command.type ?? 'conveyor';
    if (!isLineType(type)) return { ok: false, reason: 'invalid-line' };
    const elevated = command.elevated === true;
    const reason = checkLine(world, command.tiles, type, elevated);
    if (reason) return { ok: false, reason };
    const price = buildCost({ type, elevated });
    const replaced = new Map<number, Machine>();
    const built: Machine[] = [];
    let last: Machine | undefined;
    for (const tile of command.tiles) {
      const under = conveyorUnder(world, tile, type, elevated);
      last = under
        ? { ...under, type, rotation: tile.rotation, paidCents: under.type === type ? under.paidCents : price }
        : {
          type, x: tile.x, y: tile.y, rotation: tile.rotation, id: world.nextMachineId + built.length, paidCents: price,
          ...(elevated ? { elevated: true } : {}),
        };
      if (under) replaced.set(under.id, last);
      else built.push(last);
    }
    if (!last) return { ok: false, reason: 'invalid-line' };
    return {
      ok: true,
      world: {
        ...world,
        capitalCents: world.capitalCents - lineCost(world, command.tiles, type, elevated),
        nextMachineId: world.nextMachineId + built.length,
        machines: [...world.machines.map(machine => replaced.get(machine.id) ?? machine), ...built],
      },
      machine: last,
    };
  }

  if (command.kind === 'build') {
    const reason = checkBuild(world, command);
    if (reason) return { ok: false, reason };
    const replaced = conveyorsReplacedBy(world, command);
    if (replaced.length > 0) {
      const cleared = applyCommand(world, { kind: 'demolish-many', ids: replaced.map(machine => machine.id) });
      return cleared.ok ? applyCommand(cleared.world, command) : cleared;
    }
    const { type, rotation, x, y } = command;
    const machine: Machine = {
      type, rotation, x, y, id: world.nextMachineId, paidCents: buildCost(command), ...(command.elevated ? { elevated: true } : {}),
      ...depositFields(world, type, command),
    };
    return {
      ok: true,
      world: {
        ...world,
        capitalCents: world.capitalCents - machine.paidCents,
        nextMachineId: world.nextMachineId + 1,
        machines: [...world.machines, machine],
      },
      machine,
    };
  }

  if (command.kind === 'demolish-many') {
    // Every building goes, or none: the first refusal stops the whole demolition.
    if (command.ids.length === 0 || new Set(command.ids).size !== command.ids.length) return { ok: false, reason: 'missing-machine' };
    let current = world;
    for (const id of command.ids) {
      const result = applyCommand(current, { kind: 'demolish', id });
      if (!result.ok) return result;
      current = result.world;
    }
    return { ok: true, world: current, machine: null };
  }

  const machine = world.machines.find(candidate => candidate.id === command.id);
  if (!machine) return { ok: false, reason: 'missing-machine' };

  if (command.kind === 'move') {
    const reason = checkMove(world, machine, { type: machine.type, x: command.x, y: command.y, rotation: command.rotation, elevated: machine.elevated });
    if (reason) return { ok: false, reason };
    const moved: Machine = { ...machine, x: command.x, y: command.y, rotation: command.rotation, ...depositFields(world, machine.type, command) };
    return { ok: true, world: { ...world, machines: world.machines.map(candidate => candidate.id === machine.id ? moved : candidate) }, machine: moved };
  }

  if (command.kind === 'set-product-model') {
    const reason = checkProductModel(world, machine, command.model);
    if (reason) return { ok: false, reason };
    if ((machine.model ?? 'office') === command.model) return { ok: true, world, machine };
    const configured = { ...machine, model: command.model };
    return {
      ok: true,
      world: { ...world, machines: world.machines.map(candidate => candidate.id === machine.id ? configured : candidate) },
      machine: configured,
    };
  }

  if (command.kind === 'set-clock') {
    if (!isClockable(machine.type)) return { ok: false, reason: 'not-clockable' };
    if (!Number.isInteger(command.clock) || command.clock < CLOCK.min || command.clock > maxClock(machine.modules ?? 0)) {
      return { ok: false, reason: 'invalid-clock' };
    }
    // The running batch keeps its time; the next one runs at the new speed.
    const configured: Machine = { ...machine, clock: command.clock };
    if (command.clock === CLOCK.base) delete (configured as { clock?: number }).clock;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'set-modules') {
    if (!isClockable(machine.type)) return { ok: false, reason: 'not-clockable' };
    const current = machine.modules ?? 0;
    if (!Number.isInteger(command.modules) || command.modules < 0 || command.modules > CLOCK.maxModules) return { ok: false, reason: 'invalid-clock' };
    // Modules are bought at their price and taken back at the same price.
    const price = (command.modules - current) * CLOCK.moduleCents;
    if (world.capitalCents < price) return { ok: false, reason: 'insufficient-funds' };
    const clock = Math.min(machine.clock ?? CLOCK.base, maxClock(command.modules));
    const configured: Machine = { ...machine, modules: command.modules, clock, paidCents: machine.paidCents + price };
    if (command.modules === 0) delete (configured as { modules?: number }).modules;
    if (clock === CLOCK.base) delete (configured as { clock?: number }).clock;
    return { ok: true, machine: configured, world: { ...replaceMachine(world, configured), capitalCents: world.capitalCents - price } };
  }

  if (command.kind === 'choose-recipe') {
    if (!isRecipeMachine(machine.type) || !(command.recipe in recipesOf(machine.type))) return { ok: false, reason: 'not-a-producer' };
    const first = Object.keys(recipesOf(machine.type))[0];
    if ((machine.recipeId ?? first) === command.recipe) return { ok: true, world, machine };
    // Like a model switch: no batch running, and a stock the new recipe can take.
    if (world.production[machine.id]) return { ok: false, reason: 'production-busy' };
    const recipe = recipesOf(machine.type)[command.recipe]!;
    if (!fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) return { ok: false, reason: 'incompatible-inputs' };
    const configured: Machine = { ...machine, recipeId: command.recipe };
    if (command.recipe === first) delete (configured as { recipeId?: string }).recipeId;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'set-recipe') {
    if (!isComponentMachine(machine.type)) return { ok: false, reason: 'not-a-producer' };
    if (command.alternate && !alternateUnlocked(world.progress, world.research, machine.type)) return { ok: false, reason: 'recipe-locked' };
    if ((machine.alternate === true) === command.alternate) return { ok: true, world, machine };
    // Like a model switch: the stock must suit the new recipe and no batch may be running.
    if (world.production[machine.id]) return { ok: false, reason: 'production-busy' };
    const recipe = recipeOf(machine.type, undefined, null, 'modern', [], undefined, command.alternate);
    if (!recipe || !fitsInputStock(recipe, world.stocks[machine.id] ?? {}, machine.level)) return { ok: false, reason: 'incompatible-inputs' };
    const configured: Machine = command.alternate ? { ...machine, alternate: true } : { ...machine };
    if (!command.alternate) delete (configured as { alternate?: true }).alternate;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'set-rules') {
    if (machine.type !== 'smart-splitter') return { ok: false, reason: 'not-a-splitter' };
    if (!validSmartRules(command.rules)) return { ok: false, reason: 'invalid-rules' };
    const [left, front, right] = command.rules.map(rule => rule.mode === 'items' ? { mode: rule.mode, items: [...rule.items ?? []] } : { mode: rule.mode });
    const configured: Machine = { ...machine, rules: [left!, front!, right!] };
    // The default rules (any unit on every output) need no field.
    if (command.rules.every(rule => rule.mode === 'any')) delete (configured as { rules?: Machine['rules'] }).rules;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'assign-contract') {
    // Contracts are filled from the home workshop, by a shipping dock without a route.
    if (machine.type !== 'shipping' || world.region || machine.route) return { ok: false, reason: 'not-a-dock' };
    if (command.contract !== null && command.contract !== 'mission' && !world.contracts.active.some(contract => contract.id === command.contract)) {
      return { ok: false, reason: 'contract-unavailable' };
    }
    if (command.contract === 'mission' && !currentMission(world.progress, world.contracts)) return { ok: false, reason: 'contract-unavailable' };
    const configured: Machine = command.contract === null ? { ...machine } : { ...machine, contract: command.contract };
    if (command.contract === null) delete (configured as { contract?: ContractAssignment }).contract;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'take-out') {
    const stock = world.stocks[machine.id] ?? {};
    const { item, count } = command;
    if (!machineRecipe(world, machine) || !Number.isSafeInteger(count) || count < 1 || (stock[item] ?? 0) < count) {
      return { ok: false, reason: 'nothing-to-take' };
    }
    const remaining = addItems(stock, item, -count);
    const stocks: Record<string, Inventory> = { ...world.stocks, [machine.id]: remaining };
    if (inventoryTotal(remaining) === 0) delete stocks[machine.id];
    if (command.mode === 'sell') {
      const value = buybackValue(item, count);
      // Only bought units go back to the supplier, at a share of the catalogue price.
      const refunded = addItems(world.ledger.refunded ?? {}, item, count);
      if (value === null || (refunded[item] ?? 0) > (world.ledger.purchased[item] ?? 0)) return { ok: false, reason: 'not-refundable' };
      return { ok: true, machine, world: { ...world, stocks, capitalCents: world.capitalCents + value, ledger: { ...world.ledger, refunded } } };
    }
    const store = world.machines.find(candidate => RECOVERY_STORES.includes(candidate.type) &&
      holdCapacity(world.progress, world.research, candidate) - inventoryTotal(stocks[candidate.id] ?? {}) >= count);
    if (!store) return { ok: false, reason: 'no-room' };
    return { ok: true, machine, world: { ...world, stocks: { ...stocks, [store.id]: addItems(stocks[store.id] ?? {}, item, count) } } };
  }

  if (command.kind === 'set-restock') {
    if (machine.type !== 'receiving') return { ok: false, reason: 'not-a-dock' };
    const orderable = orderableItems(world.progress, world.research);
    const lots = command.lots ?? machine.restockLots ?? 1;
    if (command.items.length > RECEIVING_LEVELS[machine.level ?? 1].restockItems || new Set(command.items).size !== command.items.length ||
      command.items.some(item => !orderable.has(item)) || !Number.isInteger(lots) || lots < 1 || lots > RESTOCK_MAX_LOTS) {
      return { ok: false, reason: 'invalid-order' };
    }
    const configured: Machine = { ...machine, restock: [...command.items], restockLots: lots };
    if (command.items.length === 0) delete (configured as { restock?: readonly ItemType[] }).restock;
    if (command.items.length === 0 || lots === 1) delete (configured as { restockLots?: number }).restockLots;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }

  if (command.kind === 'set-output-filter') {
    if (machine.type !== 'receiving') return { ok: false, reason: 'not-a-dock' };
    const outputs = dockOutputs(machine);
    if (!Number.isInteger(command.port) || command.port < 0 || command.port >= outputs ||
      (command.item !== null && !ITEM_TYPES.includes(command.item))) return { ok: false, reason: 'invalid-order' };
    const filters = Array.from({ length: outputs }, (_, port) => port === command.port ? command.item : machine.outputFilters?.[port] ?? null);
    const configured: Machine = { ...machine, outputFilters: filters };
    if (filters.every(filter => filter === null)) delete (configured as { outputFilters?: Machine['outputFilters'] }).outputFilters;
    return { ok: true, machine: configured, world: replaceMachine(world, configured) };
  }


  if (command.kind === 'configure') {
    if (machine.type !== 'splitter') return { ok: false, reason: 'not-a-splitter' };
    const current = machine.filters ?? [];
    const slot = command.slot ?? 0;
    if (!Number.isInteger(slot) || slot < 0 || slot > current.length || slot >= filterSlots(machine)) return { ok: false, reason: 'invalid-order' };
    const filters = [...current];
    if (command.filter) {
      const { item, output } = command.filter;
      if (!(item in ITEMS) || !ROUTER_SIDES.includes(output) || filters.some((filter, index) => index !== slot && filter.item === item)) {
        return { ok: false, reason: 'invalid-order' };
      }
      filters[slot] = { item, output };
    } else filters.splice(slot, 1);
    const configured: Machine = { ...machine, filters };
    if (filters.length === 0) delete (configured as { filters?: readonly RouterFilter[] }).filters;
    return {
      ok: true,
      world: { ...world, machines: world.machines.map(candidate => candidate.id === machine.id ? configured : candidate) },
      machine: configured,
    };
  }

  if (command.kind === 'set-priority') {
    if (machine.type !== 'merger' || (machine.level ?? 1) < 2) return { ok: false, reason: 'not-upgradable' };
    if (command.input !== null && !MERGER_INPUTS.includes(command.input)) return { ok: false, reason: 'invalid-order' };
    const configured: Machine = { ...machine, priority: command.input ?? undefined };
    if (!command.input) delete (configured as { priority?: MergerInput }).priority;
    return {
      ok: true,
      world: { ...world, machines: world.machines.map(candidate => candidate.id === machine.id ? configured : candidate) },
      machine: configured,
    };
  }

  if (command.kind === 'order' || command.kind === 'purchase') {
    const lines = command.kind === 'purchase' ? command.lines : [{ item: command.item, supplier: command.supplier ?? 'express', lots: 1 }];
    const reason = checkPurchase(world, machine.id, lines);
    if (reason) return { ok: false, reason };
    const cost = purchaseCost(lines, regionalMaterialPercent(world), scarceItems(world));
    let stock = world.stocks[machine.id] ?? {};
    let purchased = world.ledger.purchased;
    const deliveries = [...world.deliveries];
    for (const { item, supplier, lots } of lines) {
      const lead = leadTicksOf(world, supplier, machine);
      if (lead === 0) {
        stock = addItems(stock, item, PURCHASE.lotSize * lots);
        purchased = addItems(purchased, item, PURCHASE.lotSize * lots);
        continue;
      }
      // Each lot travels as its own delivery, so that the save format and dock reservations stay per lot.
      const dueTick = world.tick + lead;
      if (!Number.isSafeInteger(dueTick)) return { ok: false, reason: 'id-limit' };
      for (let lot = 0; lot < lots; lot++) deliveries.push({ dockId: machine.id, item, supplier, dueTick });
    }
    return {
      ok: true,
      world: {
        ...world,
        capitalCents: world.capitalCents - cost,
        stocks: inventoryTotal(stock) > 0 ? { ...world.stocks, [machine.id]: stock } : world.stocks,
        deliveries,
        ledger: { ...world.ledger, purchased, purchaseSpentCents: world.ledger.purchaseSpentCents + cost },
      },
      machine,
    };
  }

  if (command.kind === 'demolish') {
    if (world.deliveries.some(delivery => delivery.dockId === machine.id)) {
      return { ok: false, reason: 'deliveries-pending' };
    }
    const lost = contentsOf(world, machine.id);
    return {
      ok: true,
      world: {
        ...world,
        machines: world.machines.filter(candidate => candidate.id !== machine.id),
        capitalCents: world.capitalCents + demolitionRefund(machine),
        stocks: withoutKey(world.stocks, machine.id),
        belts: withoutKey(world.belts, machine.id),
        routers: withoutKey(world.routers, machine.id),
        production: withoutKey(world.production, machine.id),
        wear: withoutKey(world.wear, machine.id),
        staff: unassign(world.staff, machine.id),
        ledger: inventoryTotal(lost) === 0
          ? world.ledger
          : { ...world.ledger, discarded: mergeInventories(world.ledger.discarded, lost) },
      },
      machine,
    };
  }

  const rotated = { ...machine, rotation: turnClockwise(machine.rotation) };
  const reason = checkFootprint(world, rotated, machine.id);
  if (reason) return { ok: false, reason };

  return {
    ok: true,
    world: {
      ...world,
      machines: world.machines.map(candidate => candidate.id === machine.id ? rotated : candidate),
    },
    machine: rotated,
  };
}

function unassign(staff: StaffState, machineId: number): StaffState {
  if (!staff.employees.some(employee => employee.machineId === machineId)) return staff;
  return { ...staff, employees: staff.employees.map(employee => employee.machineId === machineId ? { ...employee, machineId: null } : employee) };
}

/** World as it should be once staffing applies: base operators for unstaffed production machines. */
export function withRequiredStaff(world: World): World {
  return staffRequired(world.progress) ? { ...world, staff: assignBaseOperators(world.staff, world.machines) } : world;
}

/** True when both worlds hold the same layout, money and units, whatever their tick. */
export function sameContents(a: World, b: World): boolean {
  // Sites abroad count too: a change on a site's layout is a change of the company.
  const sameSites = a.sites.length === b.sites.length && a.sites.every((site, index) => {
    const other = b.sites[index];
    return other && site.region === other.region && SITE_LAYOUT_KEYS.every(key => site[key] === other[key]);
  });
  return sameSites && SITE_LAYOUT_KEYS.every(key => a[key] === b[key]) &&
    a.progress === b.progress && a.research === b.research && a.transfers === b.transfers && a.contracts === b.contracts &&
    a.ledger === b.ledger && a.sales === b.sales && a.design === b.design && a.deliveries === b.deliveries &&
    a.staff.employees === b.staff.employees && a.staff.paidCents === b.staff.paidCents &&
    a.wear === b.wear && a.utilities === b.utilities && a.company === b.company &&
    (a.deliveries.length === 0 || a.tick === b.tick) && a.capitalCents === b.capitalCents;
}
