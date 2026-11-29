import { AUDIENCE_RULES, BALANCE, BASE_COST_CENTS, PARTS } from './catalog';
import type { Audience, PartId } from './catalog';

/** The options chosen for a PC: one processor, one graphics solution, one cooler. */
export interface Build {
  readonly cpu: PartId;
  readonly gpu: PartId;
  readonly cooling: PartId;
}

export interface BuildStats {
  readonly unitCostCents: number;
  /** Sum of the parts' performance points. */
  readonly performance: number;
  /** Heat of the processor and graphics, in watts. */
  readonly heatW: number;
  /** Share of the cooler's capacity used at full load. */
  readonly load: number;
  /** Noise at full load, in tenths of a decibel rounded, shown in decibels. */
  readonly noiseDb: number;
}

export function validBuild(build: Build): boolean {
  return PARTS[build.cpu]?.slot === 'cpu' && PARTS[build.gpu]?.slot === 'gpu' && PARTS[build.cooling]?.slot === 'cooling';
}

/**
 * Cost, performance, heat and noise of a build. The cooler is quiet while the heat stays under half its
 * capacity; above it, its fans speed up and the noise grows with the load.
 */
export function buildStats(build: Build): BuildStats {
  const cpu = PARTS[build.cpu];
  const gpu = PARTS[build.gpu];
  const cooler = PARTS[build.cooling];
  const heatW = cpu.heatW + gpu.heatW;
  const capacity = 'capacityW' in cooler ? cooler.capacityW : 1;
  const base = 'baseNoiseDb' in cooler ? cooler.baseNoiseDb : 30;
  const load = heatW / capacity;
  const noiseDb = Math.round((base + Math.max(0, load - BALANCE.quietLoad) * BALANCE.noisePerLoad) * 10) / 10;
  return {
    unitCostCents: BASE_COST_CENTS + cpu.costCents + gpu.costCents + cooler.costCents,
    performance: cpu.performance + gpu.performance,
    heatW,
    load,
    noiseDb,
  };
}

/** How well a PC answers an audience's expectations, each from 0 (rejected) up. */
export interface Fit {
  /** Performance against the audience's target, capped at `performanceCap`. */
  readonly performance: number;
  /** 1 when quiet for this audience, 0 when too loud. */
  readonly silence: number;
  /** Weighted appeal of the PC itself, before its price. */
  readonly appeal: number;
}

export function fitFor(audience: Audience, stats: Pick<BuildStats, 'performance' | 'noiseDb'>): Fit {
  const rules = AUDIENCE_RULES[audience];
  const performance = Math.min(BALANCE.performanceCap, stats.performance / rules.performanceTarget);
  const silence = Math.min(1, Math.max(0, 1 - (stats.noiseDb - rules.comfortDb) / rules.toleranceDb));
  return { performance, silence, appeal: rules.performanceWeight * performance + rules.silenceWeight * silence };
}
