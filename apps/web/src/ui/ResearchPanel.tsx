import { ALTERNATE_RECIPES, ITEM_TYPES, PROTOTYPE, RESEARCH, RESEARCH_IDS, TIME, perMinute } from '@silicon-empire/game-data';
import { alternatePool, projectCost, projectTicks, prototypesDone, researchAvailable } from '@silicon-empire/simulation';
import { ITEM_ART } from '../art/items';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { ItemType, ProjectId, Recipe, ResearchEffect, ResearchId } from '@silicon-empire/game-data';
import type { World } from '@silicon-empire/simulation';
import type { WorkshopControls } from '../game/controls';
import type { Messages } from '../i18n';

type ProjectState = 'completed' | 'analysing' | 'active' | 'available' | 'locked';

function stateOf(world: World, id: ProjectId): ProjectState {
  const { research, progress } = world;
  if (id !== PROTOTYPE && research.completed.includes(id)) return 'completed';
  if (research.analysing?.id === id) return 'analysing';
  if (research.active === id) return 'active';
  return researchAvailable(progress, research, id) ? 'available' : 'locked';
}

const seconds = (ticks: number) => Math.ceil(ticks / TIME.ticksPerSecond);

export function effectLabel(t: Messages, effect: ResearchEffect): string {
  switch (effect.kind) {
    case 'upgrade': return t.research.upgradeEffect(t.machines[effect.machine].name);
    case 'machine': return t.research.machineEffect(t.machines[effect.machine].name);
    case 'dock-capacity': return t.research.dockEffect(effect.capacity);
    case 'rejection': return t.research.rejectionEffect(effect.every);
    case 'mk3': return t.research.mk3Effect;
    case 'dock-hub': return t.research.dockHubEffect;
    case 'branch': return t.research.branchEffect(effect.unlocks.machines.length);
  }
}

/** Parts of a project with what has already reached a laboratory. */
export function ResearchParts({ world, id }: { world: World; id: ProjectId }) {
  const { t } = useI18n();
  const { research } = world;
  const arrived = (id !== PROTOTYPE && research.completed.includes(id)) || research.analysing?.id === id;
  const delivered = research.delivered[id] ?? {};
  const cost = projectCost(world.progress, research, id);
  return (
    <ul className="milestone-parts" aria-label={t.progression.delivered}>
      {ITEM_TYPES.filter(item => (cost[item] ?? 0) > 0).map(item => {
        const required = cost[item] ?? 0;
        const count = arrived ? required : Math.min(delivered[item] ?? 0, required);
        return (
          <li key={item}>
            <img src={ITEM_ART[item]} alt="" />
            <span>{t.items[item]}</span>
            <strong>{count} / {required}</strong>
            <progress max={required} value={count} aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}

/** Remaining analysis time of the running project. */
export function AnalysisProgress({ world }: { world: World }) {
  const { t } = useI18n();
  const analysing = world.research.analysing;
  if (!analysing) return null;
  const total = projectTicks(analysing.id);
  return (
    <p className="analysis-progress">
      <progress max={total} value={total - analysing.remaining} aria-label={t.research.analysing} />
      {t.research.remaining(seconds(analysing.remaining))}
    </p>
  );
}

function ProjectCard({ world, controls, id }: { world: World; controls: WorkshopControls; id: ResearchId }) {
  const { t } = useI18n();
  const state = stateOf(world, id);
  const { requires, effect, ticks } = RESEARCH[id];
  const prerequisites = [
    ...(requires.milestones ?? []).map(milestone => t.progression.milestones[milestone]),
    ...(requires.research ?? []).map(project => t.research.projects[project]),
  ];
  const label = {
    completed: t.research.completed,
    analysing: t.research.analysing,
    active: t.research.active,
    available: t.research.available,
    locked: t.research.locked,
  }[state];
  return (
    <li className={`milestone milestone-${state === 'analysing' ? 'active' : state}`} aria-label={t.research.projects[id]}>
      <header>
        <h4>{t.research.projects[id]}</h4>
        <span className="milestone-state">{label}</span>
      </header>
      <ResearchParts world={world} id={id} />
      {state === 'analysing' && <AnalysisProgress world={world} />}
      <dl className="milestone-rewards">
        <div><dt>{t.research.effect}</dt><dd>{effectLabel(t, effect)}</dd></div>
        <div><dt>{t.research.duration}</dt><dd>{t.research.seconds(seconds(ticks))}</dd></div>
        {prerequisites.length > 0 && <div><dt>{t.research.requires}</dt><dd>{prerequisites.join(', ')}</dd></div>}
      </dl>
      {state === 'available' && (
        <button type="button" className="button button-primary" onClick={() => controls.selectResearch(id)}>
          {t.research.choose}
        </button>
      )}
      {state === 'active' && (
        <button type="button" className="button" onClick={() => controls.selectResearch(null)}>{t.research.pause}</button>
      )}
    </li>
  );
}

/** Inputs and output of a recipe with its rate per minute at 100 %. */
export function RecipeSummary({ recipe }: { recipe: Recipe }) {
  const { t, number } = useI18n();
  const inputs = (Object.entries(recipe.inputs) as [ItemType, number][]).map(([item, count]) => `${count} × ${t.items[item]}`).join(' + ');
  return (
    <span className="recipe-summary">
      {inputs} → {t.items[recipe.output]} · {t.cadence.perMinute(number(perMinute(1, recipe.ticks), 1))}
    </span>
  );
}

/** The repeatable prototype, and the choice its last analysis waits for. */
function PrototypeCard({ world, controls }: { world: World; controls: WorkshopControls }) {
  const { t } = useI18n();
  const { research } = world;
  const pool = alternatePool(world.progress);
  if (pool.length === 0) return null;
  const state = stateOf(world, PROTOTYPE);
  const label = { completed: t.research.completed, analysing: t.research.analysing, active: t.research.active, available: t.research.available, locked: t.research.locked }[state];
  return (
    <li className={`milestone milestone-${state === 'analysing' ? 'active' : state}`} aria-label={t.research.projects.prototype}>
      <header>
        <h4>{t.research.projects.prototype}</h4>
        <span className="milestone-state">{research.offer.length > 0 ? t.cadence.offerTitle : label}</span>
      </header>
      {research.offer.length > 0
        ? (
          <ul className="offer-list" aria-label={t.cadence.offerTitle}>
            {research.offer.map(machine => (
              <li key={machine}>
                <strong>{t.cadence.names[machine]}</strong> · {t.machines[machine].name}
                <RecipeSummary recipe={ALTERNATE_RECIPES[machine]} />
                <button type="button" className="button button-primary" onClick={() => controls.chooseAlternate(machine)}>
                  {t.cadence.keep}
                </button>
              </li>
            ))}
          </ul>
        )
        : state !== 'locked' && <ResearchParts world={world} id={PROTOTYPE} />}
      {state === 'analysing' && <AnalysisProgress world={world} />}
      <dl className="milestone-rewards">
        <div><dt>{t.research.effect}</dt><dd>{t.cadence.prototypeEffect}</dd></div>
        <div><dt>{t.research.duration}</dt><dd>{t.research.seconds(seconds(projectTicks(PROTOTYPE)))}</dd></div>
        <div><dt>{t.cadence.unlocked}</dt><dd>{research.alternates.length > 0 ? research.alternates.map(machine => t.cadence.names[machine]).join(', ') : t.cadence.noneUnlocked}</dd></div>
      </dl>
      <p className="placement-status">{t.cadence.prototypes(prototypesDone(research))}</p>
      {state === 'available' && research.offer.length === 0 && (
        <button type="button" className="button button-primary" onClick={() => controls.selectResearch(PROTOTYPE)}>{t.research.choose}</button>
      )}
      {state === 'active' && <button type="button" className="button" onClick={() => controls.selectResearch(null)}>{t.research.pause}</button>}
    </li>
  );
}

export function ResearchPanel({ world, controls, onClose }: {
  world: World;
  controls: WorkshopControls;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const hasLab = world.machines.some(machine => machine.type === 'lab');
  return (
    <Dialog
      wide
      title={t.research.title}
      onDismiss={onClose}
      actions={<button type="button" className="button" onClick={onClose}>{t.research.close}</button>}
    >
      <p>{t.research.intro}</p>
      {world.progress.sandbox && <p className="tier-hint">{t.research.sandbox}</p>}
      {!hasLab && <p className="text-error">{t.research.needLab}</p>}
      <ul className="milestone-list research-list">
        {RESEARCH_IDS.map(id => <ProjectCard key={id} world={world} controls={controls} id={id} />)}
        <PrototypeCard world={world} controls={controls} />
      </ul>
    </Dialog>
  );
}
