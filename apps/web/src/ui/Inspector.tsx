import {
  CONVEYOR, ITEMS, ITEM_TYPES, LAND, REGIONS, STORAGE_UNITS, TRANSPORT_MODES, MACHINES, POWER_SOURCES, inputBatches, outputCapacity, UPGRADE_COSTS, WEAR, PRODUCT_MODELS, PURCHASE, ROOMS, SUPPLIER_IDS, isFurniture,
  RECEIVING_LEVELS, RESTOCK_MAX_LOTS, SMART_ITEMS_PER_OUTPUT, SMART_MODES, isSplitter, UTILITY_UPGRADES, isBelt, isConveyor, isLineType, ALTERNATE_RECIPES, CLOCK, CLOCK_PRESETS, isClockable, maxClock, perMinute,
  isComponentMachine, isFluid, isRecipeMachine, recipesOf, POWER_PLANTS, DEPOSIT_MACHINES, TIME,
} from '@silicon-empire/game-data';
import {
  MERGER_INPUTS, ROUTER_SIDES, alternateUnlocked, buybackValue, conveyorsReplacedBy, dockOutputs, batchTicks, filterSlots, checkRoute, layoutAt, machineRecipe, rampedLineCost, lineRamps, placeOf, transferDays, monthlyPowerBill, nextLevel, powerOf, powerUse, productionTicks, repairCost, wearOf, beltStatus, beltTarget, checkBuild, checkFloor, checkLine, checkParcel, checkOrder, checkProductModel, footprintOf,
  floorCost, inventoryTotal, lineCost, modelUnlocked, operatorOf, orderCost, orderableItems, portConnections, portsOf,
  parcelPrice, productionStatus, rejectionFor, upgradeCost, roomOfMachine, routerLinks,
  buildCost, holdCapacity, solarPercent, regionalMaterialPercent, scarceItems, upgradeUnlocked,
  currentMission, isPlant, networkOf, plantKw, pressurized,
} from '@silicon-empire/simulation';
import { useState } from 'react';
import { useStore } from 'zustand';
import { ITEM_ART } from '../art/items';
import { MACHINE_ART } from '../art/machines';
import { buildsUpstairs, floorOf, isBuildTool } from '../game/controls';
import { useI18n } from '../i18n';
import { MilestoneParts } from './ProgressionPanel';
import { AnalysisProgress, RecipeSummary, ResearchParts } from './ResearchPanel';
import { ShippingDetails } from './SalesPanel';
import { Icon, gameTime } from './shared';
import type { ComponentMachine, ItemType, LineType, ProductModel, Recipe, SmartMode, SupplierId, TransportMode } from '@silicon-empire/game-data';
import type { Inventory, Machine, MergerInput, Place, Placement, RouterSide, SmartRule, World } from '@silicon-empire/simulation';
import type { Tool, WorkshopControls } from '../game/controls';

const UNITS_PER_BELT = Math.ceil(CONVEYOR.lengthUnits / CONVEYOR.spacingUnits);

/** One filter per level: the filters set, then an empty one while a slot is free. */
function FilterForm({ controls, splitter }: { controls: WorkshopControls; splitter: Machine }) {
  const filters = splitter.filters ?? [];
  const slots = Math.min(filterSlots(splitter), filters.length + 1);
  const { t } = useI18n();
  return (
    <form className="order-form" onSubmit={event => event.preventDefault()}>
      <h4>{filterSlots(splitter) > 1 ? t.inspector.filters(filters.length, filterSlots(splitter)) : t.inspector.filter}</h4>
      {Array.from({ length: slots }, (_, slot) => {
        const filter = filters[slot];
        const taken = new Set(filters.filter((_, index) => index !== slot).map(other => other.item));
        return (
          <div className="filter-slot" key={slot}>
            <label>
              <span>{slots > 1 ? t.inspector.filterSlot(slot + 1) : t.inspector.filterItem}</span>
              <select
                value={filter?.item ?? ''}
                onChange={event => {
                  const item = event.target.value as ItemType | '';
                  controls.configure(splitter.id, item ? { item, output: filter?.output ?? 'front' } : null, slot);
                }}
              >
                <option value="">{t.inspector.filterNone}</option>
                {ITEM_TYPES.filter(option => !taken.has(option)).map(option => <option key={option} value={option}>{t.items[option]}</option>)}
              </select>
            </label>
            <label>
              <span>{t.inspector.filterOutput}</span>
              <select
                value={filter?.output ?? 'front'}
                disabled={!filter}
                onChange={event => {
                  if (filter) controls.configure(splitter.id, { item: filter.item, output: event.target.value as RouterSide }, slot);
                }}
              >
                {ROUTER_SIDES.map(side => <option key={side} value={side}>{t.inspector.sides[side]}</option>)}
              </select>
            </label>
          </div>
        );
      })}
    </form>
  );
}

const SMART_DEFAULT: readonly SmartRule[] = [{ mode: 'any' }, { mode: 'any' }, { mode: 'any' }];

/** A rule per output of a smart splitter: a mode, and up to four items for the `items` mode. */
function SmartRulesForm({ controls, splitter }: { controls: WorkshopControls; splitter: Machine }) {
  const { t } = useI18n();
  const rules = splitter.rules ?? SMART_DEFAULT;
  const apply = (index: number, rule: SmartRule) => {
    const next = rules.map((current, other) => other === index ? rule : current);
    controls.setRules(splitter.id, [next[0]!, next[1]!, next[2]!]);
  };
  // Items listed on the other outputs cannot be chosen twice.
  const takenElsewhere = (index: number) => new Set(rules.flatMap((rule, other) => other === index ? [] : rule.items ?? []));
  return (
    <form className="order-form smart-rules" onSubmit={event => event.preventDefault()}>
      <h4>{t.smart.title}</h4>
      {ROUTER_SIDES.map((side, index) => {
        const rule = rules[index] ?? { mode: 'any' };
        const items = rule.items ?? [];
        const taken = takenElsewhere(index);
        const free = ITEM_TYPES.filter(item => !taken.has(item));
        return (
          <fieldset key={side} className="smart-rule">
            <legend>{t.inspector.outputSide[side]}</legend>
            <select aria-label={t.inspector.outputSide[side]} value={rule.mode} onChange={event => {
              const mode = event.target.value as SmartMode;
              const first = free.find(item => !items.includes(item));
              if (mode !== 'items') apply(index, { mode });
              else if (first) apply(index, { mode, items: [first] });
            }}>
              {SMART_MODES.map(mode => <option key={mode} value={mode}>{t.smart.modes[mode]}</option>)}
            </select>
            {rule.mode === 'items' && Array.from({ length: Math.min(SMART_ITEMS_PER_OUTPUT, items.length + 1) }, (_, slot) => (
              <select key={slot} aria-label={`${t.inspector.outputSide[side]} · ${t.smart.item(slot + 1)}`} value={items[slot] ?? ''}
                onChange={event => {
                  const item = event.target.value as ItemType | '';
                  const next = item ? [...items.slice(0, slot), item, ...items.slice(slot + 1)] : items.filter((_, other) => other !== slot);
                  if (next.length > 0) apply(index, { mode: 'items', items: next });
                }}>
                {slot >= items.length && <option value="">{t.smart.noItem}</option>}
                {slot < items.length && items.length > 1 && <option value="">{t.smart.noItem}</option>}
                {free.filter(item => item === items[slot] || !items.includes(item)).map(item => <option key={item} value={item}>{t.items[item]}</option>)}
              </select>
            ))}
          </fieldset>
        );
      })}
      <p className="order-hint">{t.smart.hint}</p>
    </form>
  );
}

/** Takes units out of a machine's input buffer, to a dock or storage, or back to the shop. */
function StockTools({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t, money } = useI18n();
  const stock = world.stocks[machine.id] ?? {};
  const items = ITEM_TYPES.filter(item => (stock[item] ?? 0) > 0);
  const [chosen, setChosen] = useState<ItemType | ''>('');
  const [count, setCount] = useState(1);
  const item = items.includes(chosen as ItemType) ? chosen as ItemType : items[0];
  if (!item) return null;
  const available = stock[item] ?? 0;
  const quantity = Math.min(Math.max(1, count), available);
  const value = buybackValue(item, quantity);
  const bought = (world.ledger.purchased[item] ?? 0) - (world.ledger.refunded?.[item] ?? 0) >= quantity;
  return (
    <form className="order-form" onSubmit={event => event.preventDefault()}>
      <h4>{t.stockTools.title}</h4>
      <label>
        <span>{t.inspector.filterItem}</span>
        <select value={item} onChange={event => setChosen(event.target.value as ItemType)}>
          {items.map(option => <option key={option} value={option}>{t.items[option]} · {stock[option]}</option>)}
        </select>
      </label>
      <label>
        <span>{t.stockTools.count}</span>
        <input type="number" min={1} max={available} step={1} value={quantity} onChange={event => setCount(Number(event.target.value) || 1)} />
      </label>
      <div className="clock-modules">
        <button type="button" className="button" onClick={() => controls.takeOut(machine.id, item, quantity, 'recover')}>{t.stockTools.recover}</button>
        <button type="button" className="button" disabled={value === null || !bought}
          onClick={() => controls.takeOut(machine.id, item, quantity, 'sell')}>
          {t.stockTools.sell(money(value ?? 0))}
        </button>
      </div>
      <p className="order-hint">{t.stockTools.hint}</p>
    </form>
  );
}

/** Upgraded mergers serve one input first. */
function PriorityForm({ controls, merger }: { controls: WorkshopControls; merger: Machine }) {
  const { t } = useI18n();
  if ((merger.level ?? 1) < 2) return null;
  return (
    <form className="order-form" onSubmit={event => event.preventDefault()}>
      <label>
        <span>{t.inspector.priority}</span>
        <select value={merger.priority ?? ''} onChange={event => controls.setPriority(merger.id, (event.target.value || null) as MergerInput | null)}>
          <option value="">{t.inspector.priorityNone}</option>
          {MERGER_INPUTS.map(side => <option key={side} value={side}>{t.inspector.inputSide[side]}</option>)}
        </select>
      </label>
    </form>
  );
}

function RouterDetails({ world, machine }: { world: World; machine: Machine }) {
  const links = routerLinks(world, machine.id);
  const held = world.routers[machine.id]?.held;
  const { t } = useI18n();
  const outputs = isSplitter(machine.type)
    ? ROUTER_SIDES.map((side, index) => [t.inspector.outputSide[side], Boolean(links?.outputs[index])] as const)
    : [[t.inspector.outputSide.front, Boolean(links?.outputs[0])] as const];
  const inputs = isSplitter(machine.type)
    ? [[t.inspector.inputSide.back, links?.fed[0]] as const]
    : MERGER_INPUTS.map((side, index) => [t.inspector.inputSide[side], links?.fed[index]] as const);
  return (
    <dl className="machine-stats logistics-stats">
      <div><dt>{t.inspector.inTransit}</dt><dd>{held ? t.items[held.item] : t.inspector.empty}</dd></div>
      {[...inputs, ...outputs].map(([label, link]) => (
        <div key={label}><dt>{label}</dt><dd>{link ? t.inspector.connected : t.inspector.free}</dd></div>
      ))}
    </dl>
  );
}

function ParcelDetails({ world, parcel, controls }: { world: World; parcel: number; controls: WorkshopControls }) {
  const { t, money } = useI18n();
  const price = parcelPrice(world);
  const error = checkParcel(world, parcel);
  const reason = error === 'locked' ? t.land.locked(t.progression.milestones[LAND.requiredFrom])
    : error === 'parcel-unavailable' ? t.land.notAdjacent
      : error ? t.errors[error] : null;
  return (
    <div className="inspector-detail">
      <h3>{t.land.title} {parcel + 1}</h3>
      <dl className="machine-stats">
        <div><dt>{t.inspector.footprint}</dt><dd>{t.land.size(LAND.parcelSize)}</dd></div>
        <div><dt>{t.land.price}</dt><dd>{money(price)}</dd></div>
      </dl>
      <button type="button" className="button button-primary" disabled={error !== null} onClick={() => controls.buyParcel(parcel)}>
        {t.land.buy(money(price))}
      </button>
      {reason ? <p className="order-hint text-error">{reason}</p> : <p className="order-hint">{t.land.hint}</p>}
    </div>
  );
}

function RoomDetails({ world, machine }: { world: World; machine: Machine }) {
  const { t } = useI18n();
  const room = roomOfMachine(world, machine);
  if (!room) return <div className="room-details"><p className="placement-status">{t.rooms.outside}</p></div>;
  const effect = room.type === 'clean-room' ? t.rooms.effects['clean-room'](ROOMS.cleanRejectionFactor)
    : room.type === 'office' ? t.rooms.effects.office(Math.min(ROOMS.maxExtraCandidates, room.desks))
      : room.type === 'break-room' ? t.rooms.effects['break-room'](room.sofas * ROOMS.seatsPerSofa)
        : t.rooms.effects.empty;
  return (
    <div className="room-details">
      <h4 className="inspector-subtitle">{t.rooms.room}</h4>
      <p><strong>{t.rooms.types[room.type]}</strong> · {t.rooms.size(room.tiles.length)}</p>
      <p>{effect}</p>
    </div>
  );
}

function LabDetails({ world, controls }: { world: World; controls: WorkshopControls }) {
  const { t } = useI18n();
  const { active, analysing } = world.research;
  return (
    <div className="headquarters-details">
      {analysing && (
        <>
          <h4 className="inspector-subtitle">{t.research.analysing}</h4>
          <p>{t.research.projects[analysing.id]}</p>
          <AnalysisProgress world={world} />
        </>
      )}
      <h4 className="inspector-subtitle">{t.research.active}</h4>
      {active
        ? <><p>{t.research.projects[active]}</p><ResearchParts world={world} id={active} /></>
        : <p className="placement-status">{t.research.none}</p>}
      <button type="button" className="button" onClick={() => controls.store.setState({ researchOpen: true })}>
        {t.workshop.research}
      </button>
    </div>
  );
}

function UpgradeButton({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t, money } = useI18n();
  const level = nextLevel(machine);
  const cost = level === null ? undefined : upgradeCost(world, machine, level);
  if (level === null || cost === undefined || !upgradeUnlocked(world.progress, world.research, machine.type, level)) return null;
  return (
    <div className="upgrade-box">
      <button type="button" className="button button-primary" disabled={world.capitalCents < cost} onClick={() => controls.upgrade(machine.id)}>
        {t.production.upgradeTo(level, money(cost))}
      </button>
      <p className="order-hint">{machine.type === 'receiving' && level >= 4 ? t.dock.upgrade(level)
        : UTILITY_UPGRADES.includes(machine.type) ? t.production.utilityUpgradeHint(machine.type, level)
        : level === 2 ? t.production.upgradeHint : t.production.upgradeHint3}</p>
    </div>
  );
}

/** Power use or output, network balance and wear of a machine. */
function PowerDetails({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t, money } = useI18n();
  const use = powerUse(machine);
  const source = POWER_SOURCES[machine.type];
  const storage = STORAGE_UNITS[machine.type];
  if (!use && !source && !storage) return null;
  if (!world.utilities.enabled) return <p className="placement-status">{t.power.legacy}</p>;
  const { networks, machineNetwork } = powerOf(world);
  const index = machineNetwork.get(machine.id);
  const network = index === undefined ? undefined : networks[index];
  const wear = wearOf(world, machine);
  return (
    <div className="room-details">
      <h4 className="inspector-subtitle">{t.power.title}</h4>
      <dl className="machine-stats">
        {use > 0 && <div><dt>{t.power.consumption}</dt><dd>{t.power.use(use)}</dd></div>}
        {source && <div><dt>{machine.type === 'solar-panel' ? t.power.peak : t.power.supply}</dt><dd>{t.power.use(source.supplyKw)}</dd></div>}
        {machine.type === 'solar-panel' && source && (
          <div><dt>{t.power.solarNow}</dt><dd>{t.power.use(Math.floor(source.supplyKw * solarPercent(world.tick) / 100))}</dd></div>
        )}
        {storage && (
          <div><dt>{t.power.charge}</dt><dd>{t.power.kwh(Math.floor((world.energy.charges[machine.id] ?? 0) / 1000), storage.capacityKwh)}</dd></div>
        )}
        {network && <div><dt>{t.power.networkLabel}</dt><dd>{t.power.network(network.demandKw, network.supplyKw)}</dd></div>}
      </dl>
      {!network && <p className="order-hint text-error">{t.power.unconnected}</p>}
      {storage?.cutOnly && <p className="order-hint">{t.power.upsHint}</p>}
      {world.energy.trippedUntil > world.tick && <p className="order-hint text-error">{t.power.tripped}</p>}
      {network && use > 0 && network.ratio < 1 && <p className="order-hint text-error">{t.power.ratio(Math.floor(network.ratio * 100))}</p>}
      {source && world.utilities.cut && source.billPerKwCents > 0 && <p className="order-hint text-error">{t.power.cut}</p>}
      {source && <p className="placement-status">{t.power.bill(money(monthlyPowerBill(world)))}</p>}
      {UPGRADE_COSTS[machine.type] && (
        <>
          <div className="staff-morale">
            <span>{t.power.wear}</span>
            <meter min={0} max={WEAR.breakdown} low={WEAR.slowFrom * 0.7} high={WEAR.slowFrom} optimum={0} value={wear} />
            <span>{Math.round(wear * 100 / WEAR.breakdown)}&#8201;%</span>
          </div>
          {wear >= WEAR.breakdown ? <p className="order-hint text-error">{t.power.broken}</p>
            : wear >= WEAR.slowFrom ? <p className="order-hint">{t.power.worn}</p> : null}
          {wear > 0 && (
            <button type="button" className="button" disabled={world.capitalCents < repairCost(machine)} onClick={() => controls.repair(machine.id)}>
              {t.power.repair(money(repairCost(machine)))}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function ProductionDetails({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t } = useI18n();
  const model = machine.model ?? 'office';
  const recipe = machineRecipe(world, { ...machine, model });
  if (!recipe) return null;
  const options = PRODUCT_MODELS.filter(option => modelUnlocked(world.progress, option) && (option !== 'custom' || world.design))
    .map(value => ({ value, error: checkProductModel(world, machine, value) }));
  const canChange = options.some(option => option.value !== model && option.error === null);
  const changeBlocked = canChange ? null : options.find(option => option.error !== null)?.error;
  const stock = world.stocks[machine.id] ?? {};
  const state = world.production[machine.id];
  // Mk2 machines start their batches with half the recipe time.
  const operator = operatorOf(world.staff, machine.id);
  // A running batch keeps the duration fixed when it started (clock, operator, wear, power).
  const duration = state?.batch?.duration ?? Math.max(
    state?.batch?.remaining ?? 0, productionTicks(world, machine, recipe, operator?.skill) ?? batchTicks(recipe, machine, operator?.skill),
  );
  const done = state?.batch ? Math.max(0, duration - state.batch.remaining) : 0;
  const every = rejectionFor(world, machine, recipe);
  const output = state?.output[recipe.output] ?? 0;
  const rejection = recipe.rejection;
  const rejectPort = rejection && portConnections(world, machine).find(port => port.kind === 'reject');
  const status = productionStatus(world, machine.id);
  return (
    <>
      {options.length > 1 && !isComponentMachine(machine.type) && !isRecipeMachine(machine.type) && (
        <div className="order-form">
          <label>
            <span>{t.production.model}</span>
            <select
              value={model}
              disabled={!canChange}
              aria-describedby={changeBlocked ? 'model-switch-help' : undefined}
              onChange={event => controls.setProductModel(machine.id, event.target.value as ProductModel)}
            >
              {options.map(({ value, error }) => (
                <option key={value} value={value} disabled={error !== null}>
                  {value === 'custom' ? world.design?.spec.name : t.production.models[value]}
                </option>
              ))}
            </select>
          </label>
          {changeBlocked && <p className="order-hint" id="model-switch-help">{t.errors[changeBlocked]}</p>}
        </div>
      )}
      <dl className="machine-stats logistics-stats">
        <div><dt>{t.inspector.state}</dt><dd className={`production-${status}`}>{t.production.status[status]}</dd></div>
        <div>
          <dt>{t.production.progress}</dt>
          <dd><progress max={duration} value={done} aria-label={t.production.progress} /> {Math.floor(done * 100 / duration)}&#8201;%</dd>
        </div>
        <div><dt>{t.production.level}</dt><dd>Mk{machine.level ?? 1}</dd></div>
        <div>
          <dt>{t.production.operator}</dt>
          <dd>
            <select
              aria-label={t.production.operator}
              value={operator?.id ?? ''}
              onChange={event => {
                const chosen = event.target.value;
                if (chosen === '') { if (operator) controls.assign(operator.id, null); }
                else controls.assign(Number(chosen), machine.id);
              }}
            >
              <option value="">{t.production.noOperator}</option>
              {world.staff.employees.filter(employee => employee.role === 'operator').map(employee => (
                <option key={employee.id} value={employee.id}>{t.production.operatorOption(employee.name, employee.skill)}</option>
              ))}
            </select>
          </dd>
        </div>
        <div><dt>{t.production.output}</dt><dd>{t.items[recipe.output]} · {output} / {outputCapacity(machine.level)}</dd></div>
        {rejectPort && (
          <div>
            <dt>{t.production.rejectPort}</dt>
            <dd className={rejectPort.connected ? undefined : 'text-error'}>
              {t.directions[rejectPort.side]} · {rejectPort.connected ? t.inspector.connected : t.inspector.notConnected}
            </dd>
          </div>
        )}
        {rejection && (
          <div><dt>{t.production.rejectBuffer}</dt><dd>{state?.output[rejection.item] ?? 0} / {outputCapacity(machine.level)}</dd></div>
        )}
      </dl>
      {every !== null && <p className="placement-status">{t.production.rejectRate(every)}</p>}
      <UpgradeButton world={world} machine={machine} controls={controls} />
      <RateDetails machine={machine} controls={controls} recipe={recipe} every={every} />
      {isClockable(machine.type) && <ClockForm world={world} machine={machine} controls={controls} />}
      {isComponentMachine(machine.type) && <RecipeChoice world={world} machine={machine} type={machine.type} controls={controls} />}
      {isRecipeMachine(machine.type) && <RecipeMachineChoice world={world} machine={machine} controls={controls} />}
      <h4 className="inspector-subtitle">{t.production.recipe}</h4>
      {machine.type === 'packager' && <p className="placement-status">{t.production.packagerInputs}</p>}
      <ul className="stock-list" aria-label={t.production.recipe}>
        {ITEM_TYPES.filter(item => (recipe.inputs[item] ?? 0) > 0).map(item => (
          <li key={item}>
            <img src={ITEM_ART[item]} alt="" />
            <span>{(recipe.inputs[item] ?? 0)} × {t.items[item]}</span>
            <strong>{stock[item] ?? 0} / {(recipe.inputs[item] ?? 0) * inputBatches(machine.level)}</strong>
          </li>
        ))}
      </ul>
      <StockTools world={world} machine={machine} controls={controls} />
    </>
  );
}

/** Nominal rate of a machine (level, clock, purity) beside what it really finished over the last minute. */
function RateDetails({ machine, controls, recipe, every }: { machine: Machine; controls: WorkshopControls; recipe: Recipe; every: number | null }) {
  const { t, number } = useI18n();
  // Batches per minute, then the good units once the quality check rejects one batch in `every`.
  const batches = perMinute(1, batchTicks(recipe, machine));
  const nominal = every ? batches * (every - 1) / every : batches;
  const measured = controls.measuredRate(machine.id);
  const rate = (value: number) => t.cadence.perMinute(number(value, 1));
  return (
    <dl className="machine-stats rate-stats" aria-label={t.cadence.nominal}>
      <div><dt>{t.cadence.nominal}</dt><dd>{rate(nominal)} {t.items[recipe.output]}</dd></div>
      <div><dt>{t.cadence.measured}</dt><dd>{measured === null ? t.cadence.measuring : rate(measured)}</dd></div>
      {(Object.entries(recipe.inputs) as [ItemType, number][]).map(([item, count]) => (
        <div key={item}><dt>{t.items[item]}</dt><dd>−{rate(batches * count)}</dd></div>
      ))}
    </dl>
  );
}

/** Clock speed slider and cadence modules. */
function ClockForm({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t, money } = useI18n();
  const modules = machine.modules ?? 0;
  const ceiling = maxClock(modules);
  const [draft, setDraft] = useState<number | null>(null);
  const clock = draft ?? machine.clock ?? CLOCK.base;
  const apply = () => {
    if (draft !== null && draft !== (machine.clock ?? CLOCK.base)) controls.setClock(machine.id, draft);
    setDraft(null);
  };
  return (
    <form className="order-form clock-form" onSubmit={event => { event.preventDefault(); apply(); }}>
      <label>
        <span>{t.cadence.clock} · {clock}&#8201;% · {t.cadence.power(powerUse({ ...machine, clock }))}</span>
        <input
          type="range" min={CLOCK.min} max={ceiling} step={1} value={clock}
          aria-label={t.cadence.clock}
          onChange={event => setDraft(Number(event.target.value))}
          onPointerUp={apply} onKeyUp={apply} onBlur={apply}
        />
      </label>
      <div className="clock-presets" role="group" aria-label={t.cadence.presets}>
        {CLOCK_PRESETS.map(preset => (
          <button key={preset} type="button" className="button" aria-pressed={clock === preset} disabled={preset > ceiling}
            onClick={() => { setDraft(null); controls.setClock(machine.id, preset); }}>
            {preset}&#8201;%
          </button>
        ))}
      </div>
      <p className="order-hint">{t.cadence.ceiling(ceiling)} · {t.cadence.clockHint}</p>
      <div className="clock-modules">
        <span>{t.cadence.modules} : {t.cadence.moduleCount(modules, CLOCK.maxModules)}</span>
        <button
          type="button" className="button" disabled={modules >= CLOCK.maxModules || world.capitalCents < CLOCK.moduleCents}
          onClick={() => controls.setModules(machine.id, modules + 1)}
        >
          {t.cadence.addModule(money(CLOCK.moduleCents))}
        </button>
        <button type="button" className="button" disabled={modules === 0} onClick={() => controls.setModules(machine.id, modules - 1)}>
          {t.cadence.removeModule(money(CLOCK.moduleCents))}
        </button>
      </div>
    </form>
  );
}

/** Standard or alternative recipe of a component machine. */
function RecipeChoice({ world, machine, type, controls }: { world: World; machine: Machine; type: ComponentMachine; controls: WorkshopControls }) {
  const { t } = useI18n();
  if (!alternateUnlocked(world.progress, world.research, type)) return <p className="placement-status">{t.cadence.alternateLocked}</p>;
  return (
    <div className="order-form">
      <label>
        <span>{t.cadence.recipe}</span>
        <select value={machine.alternate ? 'alternate' : 'standard'} onChange={event => controls.setRecipe(machine.id, event.target.value === 'alternate')}>
          <option value="standard">{t.cadence.standard}</option>
          <option value="alternate">{t.cadence.alternate(t.cadence.names[type])}</option>
        </select>
      </label>
      <RecipeSummary recipe={ALTERNATE_RECIPES[type]} />
    </div>
  );
}

function HeadquartersDetails({ world, controls }: { world: World; controls: WorkshopControls }) {
  const { t } = useI18n();
  const { progress } = world;
  if (progress.sandbox) return <p className="placement-status">{t.progression.sandbox}</p>;
  return (
    <div className="headquarters-details">
      <h4 className="inspector-subtitle">{t.production.objective}</h4>
      {progress.active
        ? <><p>{t.progression.milestones[progress.active]}</p><MilestoneParts world={world} id={progress.active} /></>
        : <p className="placement-status">{t.progression.none}</p>}
      <button type="button" className="button" onClick={() => controls.store.setState({ progressionOpen: true })}>
        {t.production.open}
      </button>
    </div>
  );
}

function LinePreview({ world, line, tool, elevated }: {
  world: World;
  line: NonNullable<ReturnType<WorkshopControls['store']['getState']>['line']>;
  tool: Tool;
  elevated: boolean;
}) {
  const floor = floorOf(tool);
  const type: LineType = isBuildTool(tool) && isLineType(tool) ? tool : 'conveyor';
  const error = floor ? checkFloor(world, line, floor) : checkLine(world, line, type, elevated);
  const cost = floor ? floorCost(world, line, floor) : elevated ? rampedLineCost(world, line, type) : lineCost(world, line, type, elevated);
  const ramps = !floor && elevated ? lineRamps(world, line) : null;
  const { t, money } = useI18n();
  return (
    <div className="inspector-detail">
      <h3>{t.inspector.line}</h3>
      <dl className="machine-stats">
        <div><dt>{t.inspector.length}</dt><dd>{t.inspector.lineTiles(line.length)}</dd></div>
        <div><dt>{t.inspector.cost}</dt><dd aria-label={t.inspector.lineCost}>{money(cost)}</dd></div>
      </dl>
      <p className={error ? 'placement-status text-error' : 'placement-status'}>
        {error ? t.errors[error] : t.inspector.lineRelease}
      </p>
      {ramps && (ramps.up || ramps.down) && <p className="placement-status">{t.cadence.ramps}</p>}
    </div>
  );
}

function MachinePreview({ placement }: { placement: Placement }) {
  return (
    <div className="machine-preview">
      <img src={MACHINE_ART[placement.type]} alt="" style={{ transform: `rotate(${placement.rotation * 90}deg)` }} />
    </div>
  );
}

function StockList({ stock, label }: { stock: Inventory; label: string }) {
  const lines = ITEM_TYPES.filter(item => (stock[item] ?? 0) > 0);
  const { t } = useI18n();
  if (lines.length === 0) return null;
  return (
    <ul className="stock-list" aria-label={label}>
      {lines.map(item => (
        <li key={item}>
          <img src={ITEM_ART[item]} alt="" />
          <span>{t.items[item]}</span>
          <strong>{stock[item]}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Route of a shipping dock towards a receiving dock of another site of the company. */
function RouteForm({ controls, company, world, dock }: { controls: WorkshopControls; company: World; world: World; dock: Machine }) {
  const { t, money } = useI18n();
  const here = placeOf(world.region);
  const places = (['home', ...company.sites.map(site => site.region)] as Place[]).filter(place => place !== here);
  const [to, setTo] = useState<Place>(dock.route?.to ?? places[0] ?? 'home');
  const docks = layoutAt(company, to)?.machines.filter(machine => machine.type === 'receiving') ?? [];
  const [chosenDock, setDock] = useState<number | null>(dock.route?.dockId ?? null);
  const dockId = docks.some(candidate => candidate.id === chosenDock) ? chosenDock : docks[0]?.id ?? null;
  const [mode, setMode] = useState<TransportMode>(dock.route?.mode ?? 'surface');
  const placeName = (place: Place) => place === 'home' ? t.sites.home : t.world.regions[place];
  const route = dockId === null ? null : { to, dockId, mode };
  const error = route ? checkRoute(company, here, dock.id, route) : 'not-a-dock';
  const gathered = inventoryTotal(world.stocks[dock.id] ?? {});
  return (
    <div className="room-details">
      <h4 className="inspector-subtitle">{t.routes.title}</h4>
      <p className="order-hint">{dock.route ? t.routes.current(placeName(dock.route.to), dock.route.dockId) : t.routes.none}</p>
      {dock.route && <p className="placement-status">{t.routes.gathered(gathered, holdCapacity(world.progress, world.research, dock))}</p>}
      <label className="order-form">
        <span>{t.routes.to}</span>
        <select value={to} onChange={event => setTo(event.target.value as Place)}>
          {places.map(place => <option key={place} value={place}>{placeName(place)}</option>)}
        </select>
      </label>
      {docks.length === 0 ? <p className="order-hint text-error">{t.routes.noDock}</p> : (
        <label className="order-form">
          <span>{t.routes.dock}</span>
          <select value={dockId ?? ''} onChange={event => setDock(Number(event.target.value))}>
            {docks.map(candidate => <option key={candidate.id} value={candidate.id}>{t.world.dockName(candidate.id)}</option>)}
          </select>
        </label>
      )}
      <label className="order-form">
        <span>{t.world.mode}</span>
        <select value={mode} onChange={event => setMode(event.target.value as TransportMode)}>
          {TRANSPORT_MODES.map(option => (
            <option key={option} value={option}>
              {t.routes.mode(t.world.modes[option === 'air' ? 'air' : 'surface'](transferDays(here, to, option), false),
                money(Math.max(1, ...[here, to].map(place => place === 'home' ? 0 : REGIONS[place].freightCentsPerKg[option]))))}
            </option>
          ))}
        </select>
      </label>
      <p className="order-hint">{t.routes.hint}</p>
      <button type="button" className="button button-primary" disabled={error !== null} onClick={() => route && controls.setRoute(here, dock.id, route)}>
        {t.routes.apply}
      </button>
      {dock.route && (
        <button type="button" className="button" disabled={gathered > 0} onClick={() => controls.setRoute(here, dock.id, null)}>
          {t.routes.remove}
        </button>
      )}
    </div>
  );
}

/** Storekeeper of a dock and the items they keep in stock. */
/** Reserves each output of a receiving dock to one component, or leaves it for everything else. */
function OutputFilterForm({ controls, dock }: { controls: WorkshopControls; dock: Machine }) {
  const { t } = useI18n();
  const outputs = dockOutputs(dock);
  const saved = RECEIVING_LEVELS[dock.level ?? 1].leadSavedPercent;
  if (outputs < 2 && saved === 0) return null;
  const filters = dock.outputFilters ?? [];
  return (
    <form className="order-form" onSubmit={event => event.preventDefault()}>
      {saved > 0 && <p className="placement-status">{t.dock.priority(saved)}</p>}
      {outputs > 1 && (
        <>
          <h4>{t.dock.outputs}</h4>
          {Array.from({ length: outputs }, (_, port) => (
            <label key={port}>
              <span>{t.dock.output(port + 1)}</span>
              <select value={filters[port] ?? ''} onChange={event => controls.setOutputFilter(dock.id, port, (event.target.value || null) as ItemType | null)}>
                <option value="">{t.dock.free}</option>
                {ITEM_TYPES.filter(item => item === filters[port] || !filters.includes(item)).map(item => <option key={item} value={item}>{t.items[item]}</option>)}
              </select>
            </label>
          ))}
          <p className="order-hint">{t.dock.outputsHint}</p>
        </>
      )}
    </form>
  );
}

function RestockForm({ controls, world, dock }: { controls: WorkshopControls; world: World; dock: Machine }) {
  const { t } = useI18n();
  const keeper = operatorOf(world.staff, dock.id);
  const storekeepers = world.staff.employees.filter(employee => employee.role === 'storekeeper');
  const chosen = dock.restock ?? [];
  const orderable = orderableItems(world.progress, world.research);
  const lots = dock.restockLots ?? 1;
  const max = RECEIVING_LEVELS[dock.level ?? 1].restockItems;
  const toggle = (item: ItemType) => controls.setRestock(dock.id, chosen.includes(item) ? chosen.filter(other => other !== item) : [...chosen, item], lots);
  return (
    <div className="room-details">
      <h4 className="inspector-subtitle">{t.inspector.restock}</h4>
      <label className="order-form">
        <span>{t.inspector.storekeeper}</span>
        <select
          value={keeper?.role === 'storekeeper' ? keeper.id : ''}
          onChange={event => {
            const chosenId = event.target.value;
            if (chosenId === '') { if (keeper) controls.assign(keeper.id, null); }
            else controls.assign(Number(chosenId), dock.id);
          }}
        >
          <option value="">{t.production.noOperator}</option>
          {storekeepers.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
        </select>
      </label>
      {!keeper && <p className="order-hint">{t.inspector.noStorekeeper}</p>}
      <p className="order-hint">{t.inspector.restockHint(PURCHASE.lotSize * lots)}</p>
      <label className="order-form">
        <span>{t.dock.lots}</span>
        <select value={lots} disabled={chosen.length === 0} onChange={event => controls.setRestock(dock.id, chosen, Number(event.target.value))}>
          {Array.from({ length: RESTOCK_MAX_LOTS }, (_, index) => index + 1).map(option => (
            <option key={option} value={option}>{t.dock.lotsOption(option, option * PURCHASE.lotSize)}</option>
          ))}
        </select>
      </label>
      <p className="placement-status">{t.dock.items(chosen.length, max)}</p>
      <ul className="restock-list" aria-label={t.inspector.restock}>
        {ITEM_TYPES.filter(item => orderable.has(item)).map(item => (
          <li key={item}>
            <label>
              <input
                type="checkbox"
                checked={chosen.includes(item)}
                disabled={!chosen.includes(item) && chosen.length >= max}
                onChange={() => toggle(item)}
              />
              <img src={ITEM_ART[item]} alt="" /> {t.items[item]}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OrderForm({ controls, world, dock }: { controls: WorkshopControls; world: World; dock: Machine }) {
  const [item, setItem] = useState<ItemType>(ITEM_TYPES[0]);
  const [supplier, setSupplier] = useState<SupplierId>('express');
  const orderable = orderableItems(world.progress, world.research);
  const pending = world.deliveries.filter(delivery => delivery.dockId === dock.id);
  const error = checkOrder(world, dock.id, item, supplier);
  const { t, money } = useI18n();
  return (
    <form
      className="order-form"
      onSubmit={event => {
        event.preventDefault();
        controls.order(dock.id, item, supplier);
      }}
    >
      <h4>{t.inspector.order}</h4>
      <label>
        <span>{t.inspector.component}</span>
        <select value={item} onChange={event => setItem(event.target.value as ItemType)}>
          {ITEM_TYPES.filter(option => orderable.has(option)).map(option => (
            <option key={option} value={option}>{t.items[option]} · {ITEMS[option].manufacturer}</option>
          ))}
        </select>
      </label>
      <label>
        <span>{t.supply.supplier}</span>
        <select value={supplier} onChange={event => setSupplier(event.target.value as SupplierId)}>
          {SUPPLIER_IDS.map(option => <option key={option} value={option}>{t.supply[option]}</option>)}
        </select>
      </label>
      <button className="button button-primary" type="submit" disabled={error !== null}>
        {t.inspector.orderButton(PURCHASE.lotSize, money(orderCost(item, supplier, regionalMaterialPercent(world), scarceItems(world))))}
      </button>
      {error && <p className="order-hint text-error">{t.errors[error]}</p>}
      {pending.length > 0 && (
        <ul className="stock-list" aria-label={t.supply.pending}>
          {pending.map((delivery, index) => (
            <li key={index}><img src={ITEM_ART[delivery.item]} alt="" /><span>{PURCHASE.lotSize} × {t.items[delivery.item]}</span>
              <strong>{gameTime(delivery.dueTick - world.tick)}</strong></li>
          ))}
        </ul>
      )}
    </form>
  );
}

function Logistics({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const definition = MACHINES[machine.type];
  const { t } = useI18n();
  if (isBelt(machine.type)) {
    const belt = world.belts[machine.id] ?? [];
    const target = beltTarget(world, machine.id);
    const receiver = target && world.machines.find(candidate => candidate.id === target.id);
    const onBelt = belt.reduce<Record<string, number>>((count, unit) => ({ ...count, [unit.item]: (count[unit.item] ?? 0) + 1 }), {});
    return (
      <>
        <dl className="machine-stats logistics-stats">
          <div><dt>{t.inspector.load}</dt><dd>{belt.length} / {UNITS_PER_BELT}</dd></div>
          <div><dt>{t.inspector.state}</dt><dd>{t.inspector.belt[beltStatus(world, machine.id)]}</dd></div>
          <div><dt>{t.inspector.destination}</dt><dd>{receiver ? t.machines[receiver.type].name : t.inspector.notConnected}</dd></div>
        </dl>
        <StockList stock={onBelt} label={t.inspector.beltUnits} />
      </>
    );
  }
  if (isSplitter(machine.type) || machine.type === 'merger') return <RouterDetails world={world} machine={machine} />;
  if (machineRecipe(world, machine)) return <ProductionDetails world={world} machine={machine} controls={controls} />;
  if (definition.capacity === 0) return null;

  const stock = world.stocks[machine.id] ?? {};
  return (
    <>
      <dl className="machine-stats logistics-stats">
        <div><dt>{t.inspector.stock}</dt><dd aria-label={t.inspector.stock}>{inventoryTotal(stock)} / {holdCapacity(world.progress, world.research, machine)}</dd></div>
        {portConnections(world, machine).map((port, index) => (
          <div key={index}>
            <dt>{port.kind === 'input' ? t.inspector.input : t.inspector.output}</dt>
            <dd>{t.directions[port.side]} · {port.connected ? t.inspector.connected : t.inspector.free}</dd>
          </div>
        ))}
      </dl>
      <StockList stock={stock} label={t.inspector.stockContents} />
    </>
  );
}

/** Recipe machines (v0.31.0): the recipe it runs, chosen while no batch is running. */
function RecipeMachineChoice({ world, machine, controls }: { world: World; machine: Machine; controls: WorkshopControls }) {
  const { t } = useI18n();
  if (!isRecipeMachine(machine.type)) return null;
  const recipes = Object.entries(recipesOf(machine.type));
  const current = machine.recipeId ?? recipes[0]?.[0];
  const running = Boolean(world.production[machine.id]?.batch);
  return (
    <div className="order-form">
      <label>
        <span>{t.fluids31.recipe}</span>
        <select value={current} disabled={running} onChange={event => controls.chooseRecipe(machine.id, event.target.value)}>
          {recipes.map(([id, recipe]) => (
            <option key={id} value={id}>
              {t.items[recipe.output]} ← {(Object.entries(recipe.inputs) as [ItemType, number][]).map(([item, count]) => `${count} ${t.items[item]}`).join(' + ')}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Whether a building takes or gives fluids, and so needs a pipe under it. */
function usesFluids(world: World, machine: Machine): boolean {
  if (machine.type === 'fluid-tank' || DEPOSIT_MACHINES[machine.type]?.some(kind => kind === 'water' || kind === 'oil' || kind === 'gas-well')) return true;
  const fuels = POWER_PLANTS[machine.type]?.fuels ?? {};
  if ((Object.keys(fuels) as ItemType[]).some(isFluid)) return true;
  const recipe = machineRecipe(world, machine);
  return recipe !== undefined && (isFluid(recipe.output) || (Object.keys(recipe.inputs) as ItemType[]).some(isFluid));
}

/** Pipe connection, pressurizer and power plant state of a building (v0.31.0). */
function FluidDetails({ world, machine }: { world: World; machine: Machine }) {
  const { t, number } = useI18n();
  const fluids = usesFluids(world, machine);
  const plant = isPlant(machine);
  if (!fluids && !plant) return null;
  const network = fluids ? networkOf(world, machine.id) : undefined;
  const burning = world.burners?.[machine.id] ?? 0;
  const fuels = POWER_PLANTS[machine.type]?.fuels ?? {};
  return (
    <div className="room-details">
      <dl className="machine-stats">
        {fluids && (
          <div>
            <dt>{t.fluids31.onPipe}</dt>
            <dd className={network ? undefined : 'text-error'}>{network ? t.fluids31.connected : t.fluids31.notConnected}</dd>
          </div>
        )}
        {plant && <div><dt>{t.fluids31.plant}</dt><dd>{t.fluids31.output(plantKw(world, machine))}</dd></div>}
        {plant && machine.type !== 'geothermal' && (
          <div>
            <dt>{t.inspector.state}</dt>
            <dd className={burning > 0 ? undefined : 'text-error'}>{burning > 0 ? t.fluids31.burning(Math.ceil(burning / TIME.ticksPerSecond)) : t.fluids31.idle}</dd>
          </div>
        )}
        {Object.keys(fuels).length > 0 && (
          <div>
            <dt>{t.fluids31.fuels}</dt>
            <dd>{(Object.entries(fuels) as [ItemType, number][]).map(([item, count]) => `${number(count, 0)} × ${t.items[item]}`).join(' + ')}</dd>
          </div>
        )}
      </dl>
      {machine.type === 'well-extractor' && !pressurized(world, machine) && <p className="order-hint text-error">{t.fluids31.noPressurizer}</p>}
    </div>
  );
}

/** Home shipping docks without a route: free sale, an accepted contract or the current mission. */
function ContractForm({ world, dock, controls }: { world: World; dock: Machine; controls: WorkshopControls }) {
  const { t } = useI18n();
  const mission = currentMission(world.progress, world.contracts);
  const value = dock.contract === undefined ? '' : String(dock.contract);
  return (
    <div className="order-form">
      <label>
        <span>{t.contracts.dock}</span>
        <select
          value={value}
          onChange={event => {
            const chosen = event.target.value;
            controls.assignContract(dock.id, chosen === '' ? null : chosen === 'mission' ? 'mission' : Number(chosen));
          }}
        >
          <option value="">{t.contracts.dockNone}</option>
          {(mission || dock.contract === 'mission') && (
            <option value="mission">{t.contracts.dockMission}{mission ? ` · ${t.contracts.order(mission.units, t.items[mission.item])}` : ''}</option>
          )}
          {world.contracts.active.map(contract => (
            <option key={contract.id} value={contract.id}>{t.contracts.order(contract.units, t.items[contract.item])} · {t.contracts.progress(contract.delivered, contract.units)}</option>
          ))}
        </select>
      </label>
      <p className="order-hint">{t.contracts.dockHint}</p>
    </div>
  );
}

/** `world` is the layout shown on the map; `company` the whole company, for what spans every site. */
export function Inspector({ controls, world, company = world }: { controls: WorkshopControls; world: World; company?: World }) {
  const { tool, hover, rotation, selectedId, selectedParcel, feedback, line, upper } = useStore(controls.store);
  const translator = useI18n();
  const { t, money } = translator;
  const selected = world.machines.find(machine => machine.id === selectedId);
  const pending = isBuildTool(tool)
    ? { type: tool, x: hover?.x ?? 0, y: hover?.y ?? 0, rotation, ...(buildsUpstairs({ tool, upper }) ? { elevated: true } : {}) }
    : null;
  const placement = pending ?? selected;
  const previewError = pending && hover ? checkBuild(world, pending) : null;
  const replaced = pending && hover ? conveyorsReplacedBy(world, pending).length : 0;
  const previewMessage = previewError
    ? t.errors[previewError]
    : hover ? t.inspector.placementOk : t.inspector.placementHint;
  const feedbackText = feedback?.message(translator);
  const definition = placement && MACHINES[placement.type];
  const footprint = placement && footprintOf(placement);

  return (
    <aside className="inspector" aria-labelledby="inspector-heading">
      <h2 id="inspector-heading"><Icon name="target" /> {t.inspector.title}</h2>

      {line && line.length > 1 ? <LinePreview world={world} line={line} tool={tool} elevated={buildsUpstairs({ tool, upper })} /> : placement && definition && footprint ? (
        <div className="inspector-detail">
          <MachinePreview placement={placement} />
          <h3>{t.machines[placement.type].name}</h3>
          <dl className="machine-stats">
            <div><dt>{t.inspector.footprint}</dt><dd>{footprint.width} × {footprint.height}</dd></div>
            <div><dt>{isBelt(placement.type) ? t.inspector.direction : t.inspector.orientation}</dt><dd>{t.directions[placement.rotation]}</dd></div>
            {selected && <div><dt>{t.inspector.anchor}</dt><dd>{selected.x + 1}, {selected.y + 1}</dd></div>}
            {selected && UTILITY_UPGRADES.includes(selected.type) && <div><dt>{t.production.level}</dt><dd>Mk{selected.level ?? 1}</dd></div>}
            {isConveyor(placement.type) && <div><dt>{t.inspector.layer}</dt><dd>{placement.elevated ? t.inspector.upperLayer : t.inspector.groundLayer}</dd></div>}
            <div><dt>{selected ? t.inspector.paid : t.inspector.cost}</dt><dd>{money(selected?.paidCents ?? buildCost(placement))}</dd></div>
            {pending && definition.capacity > 0 && <div><dt>{t.inspector.capacity}</dt><dd>{t.inspector.units(definition.capacity)}</dd></div>}
            {pending && portsOf(pending).map((port, index) => (
              <div key={index}>
                <dt>{port.kind === 'input' ? t.inspector.input : t.inspector.output}</dt>
                <dd>{t.directions[port.side]}</dd>
              </div>
            ))}
          </dl>
          <button className="button rotate-button" type="button" onClick={controls.rotate} aria-keyshortcuts="R">
            <Icon name="rotate" /> {t.inspector.rotate} <kbd>R</kbd>
          </button>
          {pending && feedbackText !== previewMessage && (
            <p className={previewError ? 'placement-status text-error' : 'placement-status'}>
              {previewMessage}
            </p>
          )}
          {pending && hover && !previewError && replaced > 0 && <p className="placement-status">{t.replace.note(replaced)}</p>}
          {selected && <Logistics world={world} machine={selected} controls={controls} />}
          {selected && UTILITY_UPGRADES.includes(selected.type) && <UpgradeButton world={world} machine={selected} controls={controls} />}
          {selected?.type === 'receiving' && <OrderForm controls={controls} world={world} dock={selected} />}
          {selected?.type === 'receiving' && <RestockForm controls={controls} world={world} dock={selected} />}
          {selected?.type === 'receiving' && <OutputFilterForm controls={controls} dock={selected} />}
          {selected?.type === 'splitter' && <FilterForm controls={controls} splitter={selected} />}
          {selected?.type === 'smart-splitter' && <SmartRulesForm key={selected.id} controls={controls} splitter={selected} />}
          {selected?.type === 'merger' && <PriorityForm controls={controls} merger={selected} />}
          {selected?.type === 'headquarters' && <HeadquartersDetails world={world} controls={controls} />}
          {selected?.type === 'lab' && <LabDetails world={world} controls={controls} />}
          {selected && isFurniture(selected.type) && <RoomDetails world={world} machine={selected} />}
          {selected && <FluidDetails world={world} machine={selected} />}
          {selected && <PowerDetails world={world} machine={selected} controls={controls} />}
          {selected?.type === 'shipping' && <ShippingDetails world={world} controls={controls} />}
          {selected?.type === 'shipping' && !world.region && !selected.route && <ContractForm world={world} dock={selected} controls={controls} />}
          {selected?.type === 'shipping' && company.sites.length > 0 && (
            <RouteForm key={selected.id} controls={controls} company={company} world={world} dock={selected} />
          )}
        </div>
      ) : selectedParcel !== null && tool === 'inspect' ? (
        <ParcelDetails world={world} parcel={selectedParcel} controls={controls} />
      ) : (
        <div className="inspector-empty">
          <span className={tool === 'demolish' ? 'empty-symbol text-error' : 'empty-symbol'}><Icon name={tool === 'demolish' ? 'trash' : 'target'} /></span>
          <h3>{tool === 'demolish' ? t.inspector.demolition : t.inspector.nothingSelected}</h3>
          <p>{tool === 'demolish' ? t.inspector.demolitionHint : t.inspector.selectionHint}</p>
        </div>
      )}

      {feedback && (
        <p className={`workshop-feedback ${feedback.kind === 'error' ? 'text-error' : 'text-success'}`} role="status">
          {feedbackText}
        </p>
      )}
    </aside>
  );
}
