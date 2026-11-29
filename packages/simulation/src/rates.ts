import { TICKS_PER_MINUTE } from '@silicon-empire/game-data';
import type { ProductionState, World } from './world';

/** Ticks of observation before a measured rate is shown. */
const MIN_SPAN = 200;

function productionOf(world: World): Map<number, ProductionState> {
  const states = new Map<number, ProductionState>();
  for (const layout of [world, ...world.sites]) {
    for (const [id, state] of Object.entries(layout.production)) states.set(Number(id), state);
  }
  return states;
}

/**
 * Measures the units each machine really finishes over the last simulated minute, from the batches seen
 * ending tick after tick. It lives beside the simulation and is not saved: it starts empty on loading.
 */
export class RateMeter {
  private readonly finished = new Map<number, number[]>();
  private start: number | null = null;

  /** Counts the batches that ended between two consecutive ticks. */
  record(previous: World, next: World): void {
    this.start ??= previous.tick;
    const after = productionOf(next);
    const machines = new Set([...next.machines, ...next.sites.flatMap(site => site.machines)].map(machine => machine.id));
    for (const [id, state] of productionOf(previous)) {
      const batch = state.batch;
      if (!batch || batch.remaining > 1 || !machines.has(id)) continue;
      // A batch ends when it leaves the machine: nothing is left running, or a new batch started.
      const current = after.get(id)?.batch;
      if (current && current.remaining === 0) continue;
      const ticks = this.finished.get(id) ?? [];
      ticks.push(next.tick);
      this.finished.set(id, ticks);
    }
    const oldest = next.tick - TICKS_PER_MINUTE;
    for (const [id, ticks] of this.finished) {
      const kept = ticks.filter(tick => tick > oldest);
      if (kept.length === 0) this.finished.delete(id);
      else if (kept.length !== ticks.length) this.finished.set(id, kept);
    }
  }

  /** Units per minute over the last minute observed, or null before enough ticks were seen. */
  perMinute(id: number, tick: number): number | null {
    if (this.start === null) return null;
    const span = Math.min(TICKS_PER_MINUTE, tick - this.start);
    if (span < MIN_SPAN) return null;
    const count = (this.finished.get(id) ?? []).filter(finished => finished > tick - span).length;
    return count * TICKS_PER_MINUTE / span;
  }
}
