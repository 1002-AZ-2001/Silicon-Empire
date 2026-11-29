import {
  CAPACITY_UPGRADES, COMPONENT_MACHINES, DOCK_CAPACITY_FACTOR, FREE_ALTERNATES, MACHINES, PROTOTYPE, PROTOTYPES, REFINERS, RESEARCH, RESEARCH_IDS, TRANSFER, UPGRADE_COSTS, UTILITY_UPGRADES,
} from '@silicon-empire/game-data';
import type { ComponentMachine, ItemType, MachineLevel, MachineType, ProjectId, Recipe, ResearchId, UpgradeLevel } from '@silicon-empire/game-data';
import type { Inventory } from './inventory';
import type { Progress } from './progress';

/**
 * Research at the laboratory. One project receives parts at a time; when they have all arrived it is
 * analysed for its duration, which only advances while a laboratory stands. A new project can collect
 * parts during an analysis and starts its own analysis afterwards.
 */
export interface ResearchState {
  readonly active: ProjectId | null;
  /** Parts delivered to each unfinished project. Kept when the active project changes. */
  readonly delivered: Readonly<Partial<Record<ProjectId, Inventory>>>;
  readonly analysing: { readonly id: ProjectId; readonly remaining: number } | null;
  /** Finished projects in completion order. Prototypes are repeatable and never listed. */
  readonly completed: readonly ResearchId[];
  /** Alternative recipes kept after prototype analyses, in order (v0.27.0). */
  readonly alternates: readonly ComponentMachine[];
  /** Alternatives offered by the last prototype, one to keep; empty when no choice is waiting. */
  readonly offer: readonly ComponentMachine[];
}

export const NO_RESEARCH: ResearchState = { active: null, delivered: {}, analysing: null, completed: [], alternates: [], offer: [] };

/**
 * Alternatives a mode can unlock with prototypes: the others than the free ones in a career, the refiners'
 * elsewhere, none in a sandbox where everything is open.
 */
export function alternatePool(progress: Progress): readonly ComponentMachine[] {
  if (progress.sandbox) return [];
  return progress.career ? COMPONENT_MACHINES.filter(machine => !isFree(machine)) : REFINERS;
}

function isFree(machine: ComponentMachine): boolean {
  return (FREE_ALTERNATES as readonly ComponentMachine[]).includes(machine);
}

export function alternateUnlocked(progress: Progress, research: ResearchState, machine: ComponentMachine): boolean {
  return progress.sandbox || isFree(machine) || research.alternates.includes(machine);
}

/** Prototypes analysed so far, including one whose offer waits for a choice. */
export function prototypesDone(research: ResearchState): number {
  return research.alternates.length + (research.offer.length > 0 ? 1 : 0);
}

/** Parts of the next prototype. */
export function prototypeCost(progress: Progress, index: number): Inventory {
  const { item, base, step } = progress.career ? PROTOTYPES.career : PROTOTYPES.classic;
  return { [item]: base + step * index };
}

/** Parts of a project; a prototype's grow with those already analysed. */
export function projectCost(progress: Progress, research: ResearchState, id: ProjectId): Inventory {
  return id === PROTOTYPE ? prototypeCost(progress, prototypesDone(research)) : RESEARCH[id].cost;
}

export function projectTicks(id: ProjectId): number {
  return id === PROTOTYPE ? PROTOTYPES.ticks : RESEARCH[id].ticks;
}

/**
 * Alternatives a finished prototype offers: the next two locked ones of the pool, starting at an
 * offset that moves with every prototype, so offers vary but replay the same way.
 */
export function prototypeOffer(progress: Progress, research: ResearchState): ComponentMachine[] {
  const locked = alternatePool(progress).filter(machine => !research.alternates.includes(machine));
  if (locked.length === 0) return [];
  const start = research.alternates.length * 3 % locked.length;
  const rotated = [...locked.slice(start), ...locked.slice(0, start)];
  return rotated.slice(0, 2);
}

/**
 * Finished projects. Sandbox workshops already have every building and Mk2 upgrade, but numeric bonuses
 * (dock capacity, rejection rate) still come from research there, without milestone prerequisites.
 */
export function researched(_progress: Progress, research: ResearchState, id: ResearchId): boolean {
  return research.completed.includes(id);
}

export function researchAvailable(progress: Progress, research: ResearchState, id: ProjectId): boolean {
  if (id === PROTOTYPE) {
    // One prototype at a time, and none while its offer waits for a choice.
    return research.analysing?.id !== PROTOTYPE && research.offer.length === 0 &&
      alternatePool(progress).some(machine => !research.alternates.includes(machine));
  }
  if (research.completed.includes(id) || research.analysing?.id === id) return false;
  const { milestones = [], research: projects = [] } = RESEARCH[id].requires;
  return (progress.sandbox || milestones.every(milestone => progress.completed.includes(milestone))) &&
    projects.every(project => research.completed.includes(project));
}

/** Units of `item` the active project still needs. */
export function researchStillNeeded(progress: Progress, research: ResearchState, item: ItemType): number {
  if (!research.active) return 0;
  const required = projectCost(progress, research, research.active)[item] ?? 0;
  return Math.max(0, required - (research.delivered[research.active]?.[item] ?? 0));
}

export function researchPartsDone(progress: Progress, research: ResearchState, id: ProjectId): boolean {
  const delivered = research.delivered[id] ?? {};
  return Object.entries(projectCost(progress, research, id)).every(([item, count]) => (delivered[item as ItemType] ?? 0) >= (count ?? 0));
}

/** A finished analysis: a research project joins the completed list, a prototype makes its offer. */
export function finishAnalysis(progress: Progress, research: ResearchState, id: ProjectId): ResearchState {
  if (id !== PROTOTYPE) return { ...research, analysing: null, completed: [...research.completed, id] };
  return { ...research, analysing: null, offer: prototypeOffer(progress, research) };
}

/** Buildings unlocked by finished research. */
export function researchMachines(progress: Progress, research: ResearchState): MachineType[] {
  return RESEARCH_IDS.flatMap(id => {
    const { effect } = RESEARCH[id];
    if (!researched(progress, research, id)) return [];
    return effect.kind === 'machine' ? [effect.machine] : effect.kind === 'branch' ? [...effect.unlocks.machines] : [];
  });
}

/**
 * Whether a machine can be upgraded to `level`. Sandbox: always. Career: the automation licence for Mk2,
 * robotics for Mk3. Classic: a research project per machine for Mk2 (the larger dock for both docks),
 * advanced automation for Mk3.
 */
export function upgradeUnlocked(progress: Progress, research: ResearchState, machine: MachineType, level: UpgradeLevel = 2): boolean {
  if (UPGRADE_COSTS[machine]?.[level] === undefined) return false;
  // Mk4 and Mk5 (receiving dock only) need Mk3 first, then the international licence (Mk4) and the
  // semiconductor licence (Mk5) in a career, or the dock hub research in classic.
  if (level >= 4) {
    if (!upgradeUnlocked(progress, research, machine, 3)) return false;
    if (progress.sandbox) return true;
    if (progress.career) return progress.career.technologies.includes('global') && (level === 4 || progress.career.technologies.includes('semiconductors'));
    return RESEARCH_IDS.some(id => RESEARCH[id].effect.kind === 'dock-hub' && researched(progress, research, id));
  }
  if (progress.sandbox) return true;
  if (progress.career) return progress.career.technologies.includes(level === 2 ? 'automation' : 'robotics');
  const mk2 = RESEARCH_IDS.some(id => {
    const { effect } = RESEARCH[id];
    // Docks, storage, routers, the laboratory and the headquarters follow the larger dock.
    return (UTILITY_UPGRADES.includes(machine) ? effect.kind === 'dock-capacity' : effect.kind === 'upgrade' && effect.machine === machine) &&
      researched(progress, research, id);
  });
  if (level === 2) return mk2;
  return mk2 && RESEARCH_IDS.some(id => RESEARCH[id].effect.kind === 'mk3' && researched(progress, research, id));
}

/** Storage capacity of a building, raised by research for the receiving dock. */
export function capacityOf(progress: Progress, research: ResearchState, type: MachineType): number {
  if (type !== 'receiving') return MACHINES[type].capacity;
  return RESEARCH_IDS.reduce((capacity, id) => {
    const { effect } = RESEARCH[id];
    return effect.kind === 'dock-capacity' && researched(progress, research, id) ? Math.max(capacity, effect.capacity) : capacity;
  }, MACHINES.receiving.capacity);
}

/**
 * Units a building holds: its capacity, multiplied by the level of a dock. A shipping dock with a route
 * gathers its next shipment instead of selling.
 */
export function holdCapacity(
  progress: Progress, research: ResearchState, machine: { readonly type: MachineType; readonly level?: MachineLevel; readonly route?: unknown },
): number {
  const factor = CAPACITY_UPGRADES.includes(machine.type) ? DOCK_CAPACITY_FACTOR[machine.level ?? 1] : 1;
  if (machine.type === 'shipping' && machine.route) return TRANSFER.dockCapacity * factor;
  return capacityOf(progress, research, machine.type) * factor;
}

/** Rejection rhythm of a recipe once quality research is done. */
export function rejectionEvery(progress: Progress, research: ResearchState, recipe: Recipe): number | null {
  if (!recipe.rejection) return null;
  return RESEARCH_IDS.reduce((every, id) => {
    const { effect } = RESEARCH[id];
    return effect.kind === 'rejection' && researched(progress, research, id) ? Math.max(every, effect.every) : every;
  }, recipe.rejection.every);
}
